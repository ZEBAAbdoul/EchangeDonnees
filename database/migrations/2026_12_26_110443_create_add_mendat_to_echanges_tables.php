<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('echanges_donnees', function (Blueprint $t) {
            $t->string('mandat_chemin')->nullable()->after('photo_taille');
            $t->string('mandat_header', 64)->nullable()->after('mandat_chemin');
            $t->string('mandat_hash', 64)->nullable()->after('mandat_header');
            $t->unsignedBigInteger('mandat_taille')->nullable()->after('mandat_hash');
        });
    }

    public function down(): void
    {
        Schema::table('echanges_donnees', function (Blueprint $t) {
            $t->dropColumn(['mandat_chemin', 'mandat_header', 'mandat_hash', 'mandat_taille']);
        });
    }
};
