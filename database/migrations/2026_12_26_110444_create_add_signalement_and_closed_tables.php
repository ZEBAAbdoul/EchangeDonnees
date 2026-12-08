<?php

// php artisan make:migration ajouter_signalements_et_cloture_echanges
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('echange_donnees_signalements', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('echange_id')->constrained('echanges_donnees')->cascadeOnDelete();
            $t->foreignUuid('agent_id')->constrained('agents')->cascadeOnDelete();
            $t->string('nature', 20);            // information | retrouve
            $t->text('contenu_chiffre');
            $t->string('nonce', 64);
            $t->string('signature', 128);
            $t->json('cles');                    // { agent_id: enveloppe scellée }
            $t->timestamps();
            $t->index(['echange_id', 'nature']);
        });

        Schema::table('echanges_donnees', function (Blueprint $t) {
            $t->timestamp('cloture_le')->nullable();
            $t->foreignUuid('cloture_par')->nullable()->constrained('agents')->nullOnDelete();
            $t->string('cloture_motif', 20)->nullable();   // retrouve | sans_objet
            $t->text('cloture_note_chiffree')->nullable();
            $t->string('cloture_note_nonce', 64)->nullable();
            $t->string('cloture_signature', 128)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('echanges_donnees', function (Blueprint $t) {
            $t->dropConstrainedForeignId('cloture_par');
            $t->dropColumn(['cloture_le', 'cloture_motif', 'cloture_note_chiffree', 'cloture_note_nonce', 'cloture_signature']);
        });
        Schema::dropIfExists('echange_donnees_signalements');
    }
};