<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ParametresSiteSeeder extends Seeder
{
    public function run(): void
    {
        $valeurs = [
            'nom_site'         => 'SED : Système d’Échange d’Informations de l’AES',
            'slogan'           => 'Échanges sécurisés entre les États de l’AES',
            'logo_url'         => '/storage/logos/aes-logo.png',
            'favicon_url'      => '/storage/favicons/dgti-favicon.ico',
            'email_contact'    => 'dgti@securite.gov.bf',
            'telephone'        => '(+226) 25 41 90 83',
            'meta_description' => 'Messagerie, documents et informations chiffrés de bout en bout entre les services de sécurité des États de l’AES.',
        ];

        $auteur = DB::table('users')->orderBy('created_at')->value('id');
        $existant = DB::table('parametres_site')->first();

        if (! $existant) {
            DB::table('parametres_site')->insert($valeurs + [
                'id'         => (string) Str::uuid(),
                'updated_by' => $auteur,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return;
        }

        // On ne complète que les champs vides : une modification faite dans l'administration est conservée
        $vides = array_filter(
            $valeurs,
            fn($v, $cle) => in_array(trim((string) ($existant->$cle ?? '')), ['', '-', '0'], true),
            ARRAY_FILTER_USE_BOTH
        );

        if ($vides) {
            DB::table('parametres_site')->where('id', $existant->id)
                ->update($vides + ['updated_by' => $auteur, 'updated_at' => now()]);
        }
    }
}
