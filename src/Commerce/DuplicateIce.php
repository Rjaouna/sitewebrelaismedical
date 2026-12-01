<?php

declare(strict_types=1);

namespace App\Commerce;

final class DuplicateIce extends \InvalidArgumentException
{
    public const MESSAGE = 'Un compte ou une demande existe déjà pour cet ICE. Connectez-vous ou contactez Relais Médical pour retrouver votre accès.';

    public function __construct()
    {
        parent::__construct(self::MESSAGE);
    }
}
