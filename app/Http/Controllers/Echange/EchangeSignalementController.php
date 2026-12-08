<?php

namespace App\Http\Controllers\Echange;

use App\Http\Controllers\Concerns\ResoutAgentCourant;
use App\Http\Controllers\Controller;
use App\Models\Agent;
use App\Models\EchangeDonnees;
use App\Models\JournalAudit;
use App\Models\SignalementEchange;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Suivi des personnes et véhicules recherchés : signalement par un destinataire,
 * clôture par l'État émetteur. Les textes sont chiffrés de bout en bout.
 */
class EchangeSignalementController extends Controller
{
    use ResoutAgentCourant;

    /** Un destinataire signale une information ou une localisation. */
    public function store(Request $request, EchangeDonnees $echange): JsonResponse
    {
        $agent = $this->agentCourant($request);

        abort_unless(in_array($echange->type, EchangeDonnees::TYPES_RECHERCHE, true), 422, "Ce type d'échange ne se signale pas.");
        abort_if($echange->estCloture(), 409, 'Cette recherche est clôturée.');

        $ligne = $echange->destinataires()
            ->where('agent_id', $agent->id)
            ->where('role', 'destinataire')
            ->first();
        abort_unless(
            $ligne && ! in_array($ligne->statut, ['emis', 'attente'], true),
            403,
            "Vous n'êtes pas destinataire de cet échange."
        );

        $data = $request->validate([
            'nature'          => ['required', Rule::in(EchangeDonnees::NATURES_SIGNALEMENT)],
            'contenu_chiffre' => ['required', 'string', 'max:20000'],
            'nonce'           => ['required', 'string', 'max:64'],
            'signature'       => ['required', 'string', 'max:128'],
            'cles'            => ['required', 'array', 'min:2', 'max:100'],
            'cles.*.agent_id' => ['required', 'uuid', 'distinct'],
            'cles.*.cle'      => ['required', 'string', 'max:512'],
        ]);

        // Seuls peuvent lire : l'auteur, l'expéditeur, les administrateurs actifs de l'État émetteur
        $autorises = Agent::query()
            ->where('est_admin', true)->where('actif', true)
            ->whereHas('organisme', fn($q) => $q->where('etat_id', $echange->etat_emetteur_id))
            ->pluck('id')
            ->push($echange->expediteur_id)
            ->push($agent->id)
            ->unique();

        $ids = collect($data['cles'])->pluck('agent_id');
        abort_if($ids->diff($autorises)->isNotEmpty(), 422, "Enveloppe destinée à un agent non autorisé.");
        abort_unless(
            $ids->contains($echange->expediteur_id) && $ids->contains($agent->id),
            422,
            "Le signalement doit être lisible par l'expéditeur et par vous."
        );

        $s = SignalementEchange::create([
            'echange_id'      => $echange->id,
            'agent_id'        => $agent->id,
            'nature'          => $data['nature'],
            'contenu_chiffre' => $data['contenu_chiffre'],
            'nonce'           => $data['nonce'],
            'signature'       => $data['signature'],
            'cles'            => collect($data['cles'])->pluck('cle', 'agent_id')->all(),
        ]);

        JournalAudit::noter($agent, 'donnees.signalement', $echange);

        return response()->json(['id' => $s->id, 'nature' => $s->nature, 'created_at' => $s->created_at], 201);
    }

    /** L'expéditeur (ou un administrateur de l'État émetteur) clôture la recherche. */
    public function cloturer(Request $request, EchangeDonnees $echange): JsonResponse
    {
        $agent = $this->agentCourant($request);
        $agent->loadMissing('organisme');

        abort_unless(in_array($echange->type, EchangeDonnees::TYPES_RECHERCHE, true), 422, "Ce type d'échange ne se clôture pas.");
        abort_if($echange->estCloture(), 409, 'Déjà clôturé.');
        abort_unless(
            in_array($echange->validation, ['non_requise', 'liberee'], true),
            422,
            "Cet échange n'a pas encore été transmis : utilisez « Annuler l'envoi »."
        );

        $estEmetteur = $echange->expediteur_id === $agent->id
            || ($agent->est_admin && $agent->organisme?->etat_id === $echange->etat_emetteur_id);
        abort_unless($estEmetteur, 403, "Seul l'État émetteur peut clôturer cette recherche.");

        $data = $request->validate([
            'motif'         => ['required', Rule::in(EchangeDonnees::MOTIFS_CLOTURE)],
            'signature'     => ['required', 'string', 'max:128'],
            'note_chiffree' => ['nullable', 'string', 'max:8000'],
            'note_nonce'    => ['required_with:note_chiffree', 'nullable', 'string', 'max:64'],
        ]);

        $echange->forceFill([
            'cloture_le'            => now(),
            'cloture_par'           => $agent->id,
            'cloture_motif'         => $data['motif'],
            'cloture_note_chiffree' => $data['note_chiffree'] ?? null,
            'cloture_note_nonce'    => $data['note_nonce'] ?? null,
            'cloture_signature'     => $data['signature'],
        ])->save();

        JournalAudit::noter($agent, 'donnees.cloture', $echange);

        return response()->json(['cloture_le' => $echange->cloture_le, 'motif' => $echange->cloture_motif]);
    }
}