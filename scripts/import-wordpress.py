"""Read the public content of a phpMyAdmin WordPress export without executing SQL."""

import argparse
from collections import Counter, defaultdict
from contextlib import nullcontext
from html import escape, unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from shutil import copyfileobj
import subprocess
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from zipfile import ZipFile


TABLES = ("posts", "postmeta", "terms", "term_taxonomy", "term_relationships", "termmeta", "options")
PUBLIC_TYPES = {"page", "post", "product", "portfolio", "nav_menu_item"}
OPTION_NAMES = {
    "blogname", "siteurl", "home", "template", "stylesheet", "page_on_front", "show_on_front",
    "page_for_posts", "permalink_structure", "category_base", "woocommerce_permalinks", "woocommerce_shop_page_id",
    "woocommerce_myaccount_page_id", "woocommerce_cart_page_id", "woocommerce_checkout_page_id",
}
META_KEYS = {
    "_menu_item_type", "_menu_item_menu_item_parent", "_menu_item_object_id", "_menu_item_object",
    "_menu_item_url", "_menu_item_target", "_thumbnail_id", "_wp_attached_file", "_wp_attachment_image_alt",
    "_product_image_gallery", "_sku", "_downloadable_files",
}
ESCAPES = {"0": "\0", "n": "\n", "r": "\r", "t": "\t", "b": "\b", "Z": "\x1a"}
SQL_ESCAPE = re.compile(r"\\(.)", re.S)
VALUE = re.compile(r"'((?:[^'\\]|\\.)*)'|(-?[0-9]+(?:\.[0-9]+)?)|NULL", re.S)
SPACE = re.compile(r"\s*")
INSERT = re.compile(
    r"^INSERT INTO \x60[^\x60\n]+?_(" + "|".join(TABLES) + r")\x60\s+\(([^)]+)\) VALUES\s*",
    re.M,
)
SHORTCODE = re.compile(r"\[/?[a-z][a-z_0-9]*(?=[\s/\]])[^\]]*\]")
ALLOWED_TAGS = {"p", "br", "h2", "h3", "h4", "h5", "ul", "ol", "li", "strong", "b", "em", "i",
                "blockquote", "table", "caption", "thead", "tbody", "tr", "th", "td", "a", "div"}
BLOCKED_TAGS = {"script", "style", "iframe", "object", "template", "noscript", "svg", "math"}
IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".bmp"}


def clean_text(value):
    return " ".join(unescape(value or "").split())


def local_path(raw):
    return "/" + raw.strip("/") + "/" if raw.strip("/") else "/"


def safe_link(raw):
    raw = (raw or "").strip()
    if not raw or re.search(r"[\x00-\x20\\]", raw):
        return None
    try:
        parts = urlsplit(raw)
    except ValueError:
        return None
    if not parts.scheme:
        return raw if not parts.netloc and raw.startswith(("/", "#")) else None
    if parts.scheme in {"mailto", "tel"}:
        return raw
    if parts.scheme not in {"http", "https"} or not parts.hostname:
        return None
    if parts.hostname.removeprefix("www.") == "relaismedical.com" and not parts.path.startswith("/wp-content/"):
        return (parts.path or "/") + ("?" + parts.query if parts.query else "") + ("#" + parts.fragment if parts.fragment else "")
    return raw


def shortcodes(value, name):
    for match in re.finditer(r"\[" + re.escape(name) + r"\b([^\]]*)\]", value):
        yield dict(re.findall(r'([a-z_0-9]+)="([^"]*)"', match[1]))


class PublicMarkup(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.output = []
        self.plain = []
        self.suppressed = []
        self.stack = []

    def handle_starttag(self, tag, attrs):
        if tag in BLOCKED_TAGS:
            self.suppressed.append(tag)
        if self.suppressed or tag not in ALLOWED_TAGS:
            return
        attributes = ""
        if tag == "a":
            target = safe_link(dict(attrs).get("href"))
            if target:
                attributes = f' href="{escape(target, quote=True)}"'
        if tag == "br":
            self.plain.append(" ")
        else:
            self.stack.append(tag)
        self.output.append(f"<{tag}{attributes}>")

    def handle_endtag(self, tag):
        if self.suppressed:
            if self.suppressed[-1] == tag:
                self.suppressed.pop()
            return
        if tag not in self.stack:
            return
        while self.stack:
            closing = self.stack.pop()
            self.output.append(f"</{closing}>")
            if closing not in {"a", "strong", "b", "em", "i"}:
                self.plain.append(" ")
            if closing == tag:
                break

    def handle_data(self, data):
        if not self.suppressed:
            self.output.append(escape(data, quote=False))
            self.plain.append(data)

    def finish(self):
        while self.stack:
            self.output.append(f"</{self.stack.pop()}>")
        html = re.sub(r"<(p|div)>\s*</\1>", "", "".join(self.output)).strip()
        return html, clean_text("".join(self.plain))


def content_markup(value):
    raw = SHORTCODE.sub("", value or "").strip()
    blocks = re.split(r"\r?\n\s*\r?\n", raw) if not re.search(r"<(?:p|ul|ol|div|h[1-6]|table)\b", raw, re.I) else [raw]
    reader = PublicMarkup()
    for block in blocks:
        if block.strip():
            reader.feed(f"<p>{block}</p>" if len(blocks) > 1 else block)
    reader.close()
    return reader.finish()


def preview_text(text, maximum=210):
    if len(text) <= maximum:
        return text
    return text[:maximum].rsplit(" ", 1)[0].rstrip(" ,;:") + "…"


def rows(sql, cursor, columns):
    while sql[cursor] == "(":
        values = []
        for column in columns:
            cursor = SPACE.match(sql, cursor + 1).end()
            match = VALUE.match(sql, cursor)
            if match is None:
                raise ValueError(f"Invalid INSERT value for {column} at offset {cursor}")
            value, number = match.groups()
            if value is not None:
                values.append(SQL_ESCAPE.sub(lambda escaped: ESCAPES.get(escaped[1], escaped[1]), value))
            else:
                values.append(number)
            cursor = SPACE.match(sql, match.end()).end()
        if sql[cursor] != ")":
            raise ValueError(f"Invalid INSERT tuple at offset {cursor}")
        yield dict(zip(columns, values, strict=True))
        cursor = SPACE.match(sql, cursor + 1).end()
        if sql[cursor] != ",":
            break
        cursor = SPACE.match(sql, cursor + 1).end()


class Export:
    def __init__(self, path):
        self.posts = {}
        self.meta = defaultdict(dict)
        self.termmeta = defaultdict(dict)
        self.terms = {}
        self.taxonomy = {}
        self.relationships = defaultdict(list)
        self.options = {}
        sql = path.read_text(encoding="utf-8-sig")
        for match in INSERT.finditer(sql):
            table, raw_columns = match.groups()
            columns = re.findall(r"\x60([a-zA-Z0-9_]+)\x60", raw_columns)
            for row in rows(sql, match.end(), columns):
                self.load_row(table, row)

    def load_row(self, table, row):
        if table == "posts":
            kind = row["post_type"]
            is_public = row["post_status"] == "publish" and not row["post_password"]
            is_media = kind == "attachment" and row["post_status"] == "inherit"
            if (kind in PUBLIC_TYPES and is_public) or is_media:
                self.posts[row["ID"]] = row
        elif table == "postmeta" and row["meta_key"] in META_KEYS:
            self.meta[row["post_id"]][row["meta_key"]] = row["meta_value"]
        elif table == "options" and row["option_name"] in OPTION_NAMES:
            self.options[row["option_name"]] = row["option_value"]
        elif table == "options" and row["option_name"].startswith("theme_mods_"):
            locations = re.search(r'"nav_menu_locations";a:\d+:\{([^}]+)\}', row["option_value"])
            if locations:
                self.options[row["option_name"]] = dict(re.findall(r's:\d+:"([^"]+)";i:(\d+);', locations[1]))
        elif table == "terms":
            self.terms[row["term_id"]] = row
        elif table == "term_taxonomy":
            self.taxonomy[row["term_taxonomy_id"]] = row
        elif table == "term_relationships":
            self.relationships[row["object_id"]].append(row["term_taxonomy_id"])
        elif table == "termmeta" and row["meta_key"] == "thumbnail_id":
            self.termmeta[row["term_id"]][row["meta_key"]] = row["meta_value"]

    def of_type(self, kind):
        return [post for post in self.posts.values() if post["post_type"] == kind]

    def terms_of(self, taxonomy):
        return {row["term_id"]: row for row in self.taxonomy.values() if row["taxonomy"] == taxonomy}

    def related_terms(self, post_id, taxonomy):
        return [self.taxonomy[key]["term_id"] for key in self.relationships[post_id]
                if key in self.taxonomy and self.taxonomy[key]["taxonomy"] == taxonomy]

    def summary(self):
        print("Publication types", Counter(post["post_type"] for post in self.posts.values()))
        print("Settings", self.options)
        print("Pages:")
        for post in self.of_type("page"):
            print(post["ID"], post["post_parent"], post["post_name"], post["post_title"], len(post["post_content"]))
        print("Menus:")
        for menu_id in self.terms_of("nav_menu"):
            print("MENU", menu_id, self.terms[menu_id]["name"])
            for post in sorted(self.of_type("nav_menu_item"), key=lambda row: int(row["menu_order"])):
                if menu_id not in self.related_terms(post["ID"], "nav_menu"):
                    continue
                meta = self.meta[post["ID"]]
                item_id = meta.get("_menu_item_object_id")
                target = self.posts.get(item_id) or self.terms.get(item_id) or {}
                url = urlsplit(meta.get("_menu_item_url") or "")
                path = url.path or "#"
                if url.hostname and url.hostname.removeprefix("www.") != "relaismedical.com":
                    path = f"{url.scheme}://{url.hostname}{url.path}"
                print(post["ID"], meta.get("_menu_item_menu_item_parent"), post["post_title"],
                      meta.get("_menu_item_object"), item_id, target.get("post_title", target.get("name", "")), path)
        print("Product categories:")
        for term_id, row in self.terms_of("product_cat").items():
            term = self.terms[term_id]
            print(term_id, row["parent"], row["count"], term["slug"], term["name"])


class PublicMedia:
    def __init__(self, export, uploads, directory, archive, temporary):
        self.export = export
        self.uploads = uploads.resolve()
        self.directory = directory.resolve()
        self.archive = archive
        self.temporary = temporary
        self.files = {}
        self.missing = set()

    def image(self, media_id, alt=None, max_width=1080):
        item = self.export.posts.get(media_id, {})
        if item.get("post_type") != "attachment" or not item["post_mime_type"].startswith("image/"):
            return None
        if media_id in self.missing:
            return None
        if media_id not in self.files:
            relative = self.export.meta[media_id].get("_wp_attached_file") or ""
            source = (self.uploads / relative).resolve()
            if not source.is_relative_to(self.uploads) or source.suffix.lower() not in IMAGE_SUFFIXES:
                self.missing.add(media_id)
                return None
            if not source.is_file():
                source = self.from_archive(source.relative_to(self.uploads), media_id)
            if source is None:
                self.missing.add(media_id)
                return None
            self.files[media_id] = {
                "id": media_id,
                "source": str(source),
                "destination": str(self.directory / f"{media_id}.webp"),
                "max_width": max_width,
            }
        else:
            record = self.files[media_id]
            record["max_width"] = max(max_width, record["max_width"])
        return {
            "src": f"images/wordpress/{media_id}.webp",
            "alt": clean_text(alt or self.export.meta[media_id].get("_wp_attachment_image_alt")),
        }

    def from_archive(self, relative, media_id):
        if self.archive is None:
            return None
        member = "uploads/" + relative.as_posix()
        try:
            entry = self.archive.getinfo(member)
        except KeyError:
            return None
        if entry.file_size > 64 * 1024 * 1024:
            return None
        destination = self.temporary / (media_id + relative.suffix.lower())
        with self.archive.open(entry) as original, destination.open("wb") as output:
            copyfileobj(original, output)
        return destination

    def gallery(self, ids, title):
        return [image for media_id in dict.fromkeys(ids) if (image := self.image(media_id, title))]

    def prepare(self):
        self.directory.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            ["php", "-d", "xdebug.mode=off", "-d", "memory_limit=384M", str(Path(__file__).with_name("prepare-media.php"))],
            input=json.dumps(list(self.files.values()), ensure_ascii=True),
            encoding="utf-8",
            check=True,
        )


class PublicSite:
    def __init__(self, export, media):
        self.export = export
        self.media = media
        self.categories = {}
        self.products = {}
        self.documents = {}
        self.term_categories = export.terms_of("product_cat")
        self.news_path = local_path((export.options.get("category_base") or "category") + "/actualites")
        bases = dict(re.findall(r's:\d+:"([^"]+)";s:\d+:"([^"]*)"', export.options["woocommerce_permalinks"]))
        self.product_base = bases["product_base"].strip("/")
        self.category_base = bases["category_base"].strip("/")

    def category_path(self, term_id):
        hierarchy = []
        while term_id in self.term_categories and term_id not in hierarchy:
            hierarchy.append(term_id)
            term_id = self.term_categories[term_id]["parent"]
        return local_path(self.category_base + "/" + "/".join(
            self.export.terms[key]["slug"] for key in reversed(hierarchy)
        ))

    def page_path(self, page):
        if page["ID"] == self.export.options["page_on_front"]:
            return "/"
        parent = self.export.posts.get(page["post_parent"])
        root = self.page_path(parent) if parent and parent["post_type"] == "page" else "/"
        return local_path(root + page["post_name"])

    def menu(self, term_id):
        items = defaultdict(list)
        for post in sorted(self.export.of_type("nav_menu_item"), key=lambda row: int(row["menu_order"])):
            if term_id not in self.export.related_terms(post["ID"], "nav_menu"):
                continue
            meta = self.export.meta[post["ID"]]
            kind, key = meta.get("_menu_item_object"), meta.get("_menu_item_object_id")
            label = clean_text(post["post_title"])
            if kind == "page" and key in self.export.posts:
                target = self.export.posts[key]
                path = self.page_path(target)
                label = label or clean_text(target["post_title"])
            elif kind == "product_cat" and key in self.term_categories:
                path = self.category_path(key)
                label = label or self.categories[path]["name"]
            elif kind == "category" and key in self.export.terms:
                path = local_path((self.export.options.get("category_base") or "category") + "/" + self.export.terms[key]["slug"])
                label = label or clean_text(self.export.terms[key]["name"])
            elif kind == "custom":
                path = safe_link(meta.get("_menu_item_url"))
                if not path:
                    continue
                if path.startswith("/") and "?" not in path and "#" not in path:
                    path = local_path(path)
            else:
                continue
            label = {"A Propos": "À propos", "Bloc Opératoire": "Bloc opératoire",
                     "Mobilier Hospitalier": "Mobilier hospitalier"}.get(label, label)
            items[meta.get("_menu_item_menu_item_parent", "0")].append((post["ID"], {"name": label, "path": path}))

        def children(parent, visited):
            return [{**item, "children": children(item_id, visited | {item_id})}
                    for item_id, item in items[parent] if item_id not in visited]

        return children("0", set())

    def load_catalog(self):
        for key, source in self.term_categories.items():
            term = self.export.terms[key]
            title = clean_text(term["name"])
            title = {"Mobilier Hospitalier": "Mobilier hospitalier", "Bloc Opératoire": "Bloc opératoire",
                     "Mère et Enfant": "Mère et enfant", "Matérnité": "Maternité"}.get(title, title)
            path = self.category_path(key)
            self.categories[path] = {
                "name": title,
                "path": path,
                "parent": self.category_path(source["parent"]) if source["parent"] in self.term_categories else None,
                "image": self.media.image(self.export.termmeta[key].get("thumbnail_id"), title, 820),
                "description": content_markup(source["description"])[1],
            }

        for post in self.export.of_type("product"):
            key = post["ID"]
            meta = self.export.meta[key]
            path = local_path(self.product_base + "/" + post["post_name"])
            title = clean_text(post["post_title"])
            body, text = content_markup(post["post_content"])
            excerpt, short_text = content_markup(post["post_excerpt"])
            assigned = self.export.related_terms(key, "product_cat")
            visibility = {self.export.terms[term]["slug"] for term in self.export.related_terms(key, "product_visibility")}
            gallery = self.media.gallery(
                filter(None, [meta.get("_thumbnail_id"), *(meta.get("_product_image_gallery") or "").split(",")]),
                title,
            )
            self.products[path] = {
                "name": title,
                "path": path,
                "excerpt": preview_text(text or short_text),
                "description": body if text else "",
                "features": excerpt if short_text and short_text != text else "",
                "sku": clean_text(meta.get("_sku")),
                "categories": [self.category_path(category) for category in assigned],
                "listed": "exclude-from-catalog" not in visibility,
                "image": gallery[0] if gallery else None,
                "gallery": gallery,
            }

    def load_documents(self):
        attachments = defaultdict(list)
        for media in self.export.of_type("attachment"):
            if media["post_mime_type"].startswith("image/"):
                attachments[media["post_parent"]].append(media["ID"])

        for kind in ("post", "portfolio"):
            for post in self.export.of_type(kind):
                key = post["ID"]
                title = clean_text(post["post_title"])
                path = local_path(("portfolio/" if kind == "portfolio" else "") + post["post_name"])
                body, plain = content_markup(post["post_content"])
                galleries = [media_id for gallery in shortcodes(post["post_content"], "vc_gallery")
                             for media_id in gallery.get("images", "").split(",")]
                # Portfolio photos are attached directly to their public project.
                image_ids = filter(None, [self.export.meta[key].get("_thumbnail_id"),
                                          *(galleries or attachments[key])])
                images = self.media.gallery(image_ids, title)
                self.documents[path] = {
                    "kind": "news" if kind == "post" else "project",
                    "name": title,
                    "path": path,
                    "date": post["post_date"][:10],
                    "excerpt": preview_text(plain),
                    "description": body if plain else "",
                    "image": images[0] if images else None,
                    "gallery": images,
                }

    def business(self):
        about = self.export.posts["174"]["post_content"]
        sav = self.export.posts["176"]["post_content"]
        contact = self.export.posts["178"]["post_content"]
        contact_items = [clean_text(item["text"]) for item in shortcodes(contact, "nectar_icon_list_item") if "text" in item]
        address = next(value for value in contact_items if "Casablanca" in value)
        phone = next(value for value in contact_items if value.startswith("+212"))
        email = next(value for value in contact_items if "@" in value)
        names = {"61": "Comen", "62": "Malvestio", "1117": "Humeca", "1133": "TOP",
                 "1119": "Quantel Medical", "60": "Fazzini", "59": "MEIA", "85": "Stema"}
        partners = [image for item in shortcodes(about, "client")
                    if (image := self.media.image(item.get("image"), names.get(item.get("image")), 320))]
        founders = [
            {"name": clean_text(item["name"]), "role": clean_text(item["job_position"]),
             "image": self.media.image(item.get("image_url"), clean_text(item["name"]), 480)}
            for item in shortcodes(about, "team_member") if "name" in item and "job_position" in item
        ]
        return {
            "email": email,
            "phone": phone,
            "address": address,
            "since": "2018",
            "aboutImage": self.media.image("789", "Locaux de Relais Médical à Casablanca", 1280),
            "partners": partners,
            "founders": founders,
            "services": [clean_text(item["link_text"]) for item in shortcodes(sav, "nectar_cta") if "link_text" in item],
        }

    def build(self):
        self.load_catalog()
        self.load_documents()
        locations = self.export.options["theme_mods_" + self.export.options["stylesheet"]]
        return {
            "business": self.business(),
            "menu": {"desktop": self.menu(locations["top_nav"]), "mobile": self.menu(locations["off_canvas_nav"])},
            "newsPath": self.news_path,
            "categories": self.categories,
            "products": self.products,
            "documents": self.documents,
        }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dump", type=Path)
    parser.add_argument("--uploads", type=Path)
    parser.add_argument("--uploads-zip", type=Path)
    parser.add_argument("--output", type=Path, default=Path("config/site-content.json"))
    parser.add_argument("--images", type=Path, default=Path("assets/images/wordpress"))
    args = parser.parse_args()
    export = Export(args.dump)
    if not args.uploads:
        export.summary()
        return

    archive = ZipFile(args.uploads_zip) if args.uploads_zip else nullcontext()
    with archive as bundle, TemporaryDirectory(prefix="relais-media-") as temporary:
        media = PublicMedia(export, args.uploads, args.images, bundle, Path(temporary))
        content = PublicSite(export, media).build()
        media.prepare()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(content, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(content['products'])} products, {len(content['documents'])} news and projects, {len(media.files)} images.")
    if media.missing:
        print(f"{len(media.missing)} referenced images were unavailable in the local uploads.")


if __name__ == "__main__":
    main()
