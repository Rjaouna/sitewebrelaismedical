<?php

declare(strict_types=1);

namespace App\Commerce;

use Doctrine\ORM\EntityManager;
use Doctrine\ORM\ORMSetup;
use Doctrine\ORM\Proxy\ProxyFactory;

final class CommerceEntities
{
    private ?EntityManager $manager = null;

    public function __construct(private readonly Store $store)
    {
    }

    public function manager(): EntityManager
    {
        if ($this->manager && $this->manager->isOpen()) {
            return $this->manager;
        }
        $configuration = ORMSetup::createAttributeMetadataConfig([dirname(__DIR__).'/Entity'], isDevMode: true);
        if (PHP_VERSION_ID >= 80400) {
            $configuration->enableNativeLazyObjects(true);
        } else {
            $configuration->setProxyDir(sys_get_temp_dir());
            $configuration->setProxyNamespace('App\DoctrineProxy');
            $configuration->setAutoGenerateProxyClasses(ProxyFactory::AUTOGENERATE_EVAL);
        }

        return $this->manager = new EntityManager($this->store->connection(), $configuration);
    }
}
