<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class EchangeDonnees extends Model
{
    use HasUuids;

    protected $table = 'echanges_donnees';

    /**
     * Types d'échanges acceptés.
     * Le contenu reste chiffré de bout en bout.
     */
    public const TYPES = [
        'alerte',
        'personne',
        'vehicule',
        'incident',
        'demande',
    ];

    public const PRIORITES = [
        'normale',
        'haute',
        'urgente',
    ];

    /**
     * Types pouvant recevoir une photo chiffrée.
     */
    public const TYPES_AVEC_PHOTO = [
        'personne',
        'vehicule',
    ];

    /**
     * Types pouvant recevoir un scan de mandat chiffré.
     */
    public const TYPES_AVEC_MANDAT = [
        'personne',
    ];

    /** Types « recherchés » : signalement et clôture possibles. */
    public const TYPES_RECHERCHE = ['personne', 'vehicule'];

    public const NATURES_SIGNALEMENT = ['information', 'retrouve'];

    public const MOTIFS_CLOTURE = ['retrouve', 'sans_objet'];

    /**
     * États possibles du processus de validation.
     */
    public const VALIDATIONS = [
        'non_requise',
        'en_attente',
        'validee',
        'liberee',
        'refusee',
        'expiree',
        'annulee',
    ];

    /**
     * États dans lesquels l'expéditeur peut encore annuler l'échange
     * (rien n'a encore été remis à l'autre État).
     */
    public const ANNULABLES = [
        'en_attente',
        'validee',
    ];

    protected $fillable = [
        'expediteur_id',
        'type',
        'niveau',
        'priorite',
        'contenu_chiffre',
        'nonce',
        'signature',
        'photo_chemin',
        'photo_header',
        'photo_hash',
        'photo_taille',
        'mandat_chemin',
        'mandat_header',
        'mandat_hash',
        'mandat_taille',

        // Validation interétatique
        'etat_emetteur_id',
        'validation',
        'expire_le',
        'valide_le',
        'libere_le',
        'libere_par',

        // Clôture (signalement « recherché »)
        'cloture_le',
        'cloture_par',
        'cloture_motif',
        'cloture_note_chiffree',
        'cloture_note_nonce',
        'cloture_signature',
    ];

    /**
     * Le chemin physique de la photo ne doit jamais
     * être exposé dans les réponses JSON.
     */
    protected $hidden = ['photo_chemin', 'mandat_chemin'];

    /**
     * Conversions automatiques.
     */
        /**
     * Conversions automatiques (propriété : compatible Laravel 10).
     */
    protected $casts = [
        'niveau'        => 'integer',
        'photo_taille'  => 'integer',
        'mandat_taille' => 'integer',
        'expire_le'     => 'datetime',
        'valide_le'     => 'datetime',
        'libere_le'     => 'datetime',
        'cloture_le'    => 'datetime',
    ];

    /**
     * Agent ayant créé l'échange.
     */
    public function expediteur(): BelongsTo
    {
        return $this->belongsTo(
            Agent::class,
            'expediteur_id'
        );
    }

    /**
     * État d'origine de l'échange.
     */
    public function etatEmetteur(): BelongsTo
    {
        return $this->belongsTo(
            Etat::class,
            'etat_emetteur_id'
        );
    }

    /**
     * Agent ayant libéré l'échange.
     */
    public function liberateur(): BelongsTo
    {
        return $this->belongsTo(
            Agent::class,
            'libere_par'
        );
    }

    /**
     * Agent ayant clôturé l'échange.
     */
    public function cloturant(): BelongsTo
    {
        return $this->belongsTo(
            Agent::class,
            'cloture_par'
        );
    }

    /**
     * Destinataires de l'échange (et administrateurs valideurs : colonne « role »).
     */
    public function destinataires(): HasMany
    {
        return $this->hasMany(
            EchangeDonneesDestinataire::class,
            'echange_id'
        );
    }

    /**
     * Décisions des administrateurs valideurs.
     */
    public function validations(): HasMany
    {
        return $this->hasMany(
            EchangeDonneesValidation::class,
            'echange_id'
        );
    }

    /**
     * Vérifie si l'échange nécessite une validation interétatique.
     */
    public function necessiteValidation(): bool
    {
        return $this->validation !== 'non_requise';
    }

    /**
     * Vérifie si l'échange est libéré.
     */
    public function estLibere(): bool
    {
        return $this->validation === 'liberee'
            && $this->libere_le !== null;
    }

    /**
     * Vérifie si l'expéditeur peut encore annuler l'échange.
     */
    public function estAnnulable(): bool
    {
        return in_array($this->validation, self::ANNULABLES, true);
    }

    /**
     * Vérifie si l'échange est clôturé.
     */
    public function estCloture(): bool
    {
        return $this->cloture_le !== null;
    }

    /**
     * Vérifie si l'échange est un signalement « recherché » clôturable.
     */
    public function estCloturable(): bool
    {
        return $this->estLibere()
            && in_array($this->type, self::TYPES_RECHERCHE, true)
            && ! $this->estCloture();
    }

    /**
     * Expire les échanges dont le délai de validation est dépassé.
     *
     * Seuls les échanges en attente sont concernés.
     */
    public static function expirerEchus(): int
    {
        return static::query()
            ->where('validation', 'en_attente')
            ->whereNotNull('expire_le')
            ->where('expire_le', '<=', now())
            ->update([
                'validation' => 'expiree',
                'updated_at' => now(),
            ]);
    }

    public function signalements(): HasMany
    {
        return $this->hasMany(SignalementEchange::class, 'echange_id');
    }

    public function cloturePar(): BelongsTo
    {
        return $this->belongsTo(Agent::class, 'cloture_par');
    }


}
