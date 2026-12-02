<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('users', function (Blueprint $t) {
            $t->foreignUuid('etat_id')->nullable()->constrained('etats')->nullOnDelete();
        });

        // Les comptes déjà agents héritent du pays de leur organisme
        DB::statement('
            UPDATE users u SET etat_id = o.etat_id
            FROM agents a JOIN organismes o ON o.id = a.organisme_id
            WHERE a.user_id = u.id
        ');
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $t) => $t->dropConstrainedForeignId('etat_id'));
    }
};