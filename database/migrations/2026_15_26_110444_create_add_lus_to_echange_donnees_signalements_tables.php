<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // ADAPTER : nom réel de la table (propriété $table du modèle SignalementEchange,
    // sinon Laravel utilise « signalement_echanges »)
    private string $table = 'echange_donnees_signalements';

    public function up(): void
    {
        Schema::table($this->table, function (Blueprint $t) {
            $t->json('lus')->nullable();   // identifiants des agents qui ont vu le signalement
        });
    }

    public function down(): void
    {
        Schema::table($this->table, function (Blueprint $t) {
            $t->dropColumn('lus');
        });
    }
};