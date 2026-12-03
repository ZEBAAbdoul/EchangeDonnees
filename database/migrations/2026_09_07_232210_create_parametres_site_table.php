<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('parametres_site', function (Blueprint $table) {
    $table->uuid('id')->primary();
    $table->string('nom_site', 150);
    $table->string('slogan', 255)->nullable();
    $table->string('logo_url', 255)->nullable();
    $table->string('favicon_url', 255)->nullable();
    $table->string('email_contact', 150)->nullable();   // support technique
    $table->string('telephone', 100)->nullable();        // support technique
    $table->string('meta_description', 255)->nullable();

    // Traçabilité : utilisateur ayant effectué la dernière modification
    $table->uuid('updated_by')->nullable();
    $table->timestamps();
});

        // Ajout de la clé étrangère dans un second temps pour éviter les conflits d'ordre
        Schema::table('parametres_site', function (Blueprint $table) {
            $table->foreign('updated_by')
                  ->references('id')
                  ->on('users')
                  ->nullOnDelete();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('parametres_site', function (Blueprint $table) {
            $table->dropForeign(['updated_by']);
        });

        Schema::dropIfExists('parametres_site');
    }
};
