<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SignalementEchange extends Model
{
    use HasUuids;

    protected $table = 'echange_donnees_signalements';

    protected $fillable = [
        'echange_id', 'agent_id', 'nature',
        'contenu_chiffre', 'nonce', 'signature', 'cles',
    ];

    protected $hidden = ['cles'];

        protected $casts = [
        'cles' => 'array',
        'lus'  => 'array',
    ];

    public function echange(): BelongsTo
    {
        return $this->belongsTo(EchangeDonnees::class, 'echange_id');
    }

    public function agent(): BelongsTo
    {
        return $this->belongsTo(Agent::class, 'agent_id');
    }
}