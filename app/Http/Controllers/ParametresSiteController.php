<?php

namespace App\Http\Controllers;

use App\Models\ParametresSite;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;

class ParametresSiteController extends Controller
{
    /** Champs texte gérés par le formulaire. */
    private const CHAMPS_TEXTE = [
        'nom_site',
        'slogan',
        'email_contact',
        'telephone',
        'meta_description',
    ];

    /** Champs fichiers : champ => dossier de stockage (disque public). */
    private const CHAMPS_FICHIERS = [
        'logo_url'    => 'parametres/logos',
        'favicon_url' => 'parametres/favicons',
    ];

    public function index()
    {
        try {
            $parametres = ParametresSite::with('updatedBy')->first();

            if (!$parametres) {
                session()->flash('info', 'Aucun paramètre trouvé. Veuillez créer les paramètres du site.');
            }

            return view('admin.parametres.index', compact('parametres'));
        } catch (\Exception $e) {
            Log::error('Erreur lors de la récupération des paramètres : ' . $e->getMessage());

            return view('admin.parametres.index', [
                'parametres' => null,
            ])->with('error', 'Erreur lors de la récupération des paramètres.');
        }
    }

    public function store(Request $request)
    {
        try {
            if (ParametresSite::first()) {
                $message = 'Les paramètres existent déjà. Utilisez la modification pour les mettre à jour.';

                if ($request->ajax()) {
                    return response()->json(['status' => false, 'message' => $message], 422);
                }

                return redirect()->route('admin.parametres.index')->with('error', $message);
            }

            $validator = $this->validator($request);

            if ($validator->fails()) {
                return $this->validationFailed($request, $validator);
            }

            $data = $request->only(self::CHAMPS_TEXTE);
            $data = array_merge($data, $this->handleFiles($request));
            $data['updated_by'] = Auth::id();

            ParametresSite::create($data);

            $this->clearCache();

            if ($request->ajax()) {
                return response()->json([
                    'status'  => true,
                    'message' => 'Paramètres créés avec succès !',
                ]);
            }

            return redirect()->route('admin.parametres.index')
                ->with('success', 'Paramètres créés avec succès !');
        } catch (\Exception $e) {
            Log::error('Erreur lors de la création des paramètres : ' . $e->getMessage());

            return $this->failure($request, 'Erreur lors de la création des paramètres.');
        }
    }

    public function update(Request $request, $parametre)
    {
        try {
            $parametres = ParametresSite::find($parametre);

            if (!$parametres) {
                if ($request->ajax()) {
                    return response()->json(['status' => false, 'message' => 'Paramètres non trouvés'], 404);
                }

                return redirect()->route('admin.parametres.index')->with('error', 'Paramètres non trouvés');
            }

            $validator = $this->validator($request);

            if ($validator->fails()) {
                return $this->validationFailed($request, $validator);
            }

            $data = $request->only(self::CHAMPS_TEXTE);
            $data = array_merge($data, $this->handleFiles($request, $parametres));
            $data['updated_by'] = Auth::id();

            $parametres->update($data);

            $this->clearCache();

            if ($request->ajax()) {
                return response()->json([
                    'status'  => true,
                    'message' => 'Paramètres mis à jour avec succès !',
                ]);
            }

            return redirect()->route('admin.parametres.index')
                ->with('success', 'Paramètres mis à jour avec succès !');
        } catch (\Exception $e) {
            Log::error('Erreur lors de la mise à jour des paramètres : ' . $e->getMessage());

            return $this->failure($request, 'Erreur lors de la mise à jour des paramètres.');
        }
    }

    public function destroy($id)
    {
        try {
            $parametres = ParametresSite::find($id);

            if (!$parametres) {
                return redirect()->route('admin.parametres.index')
                    ->with('error', 'Paramètres non trouvés');
            }

            foreach (array_keys(self::CHAMPS_FICHIERS) as $champ) {
                $this->deleteStoredFile($parametres->{$champ});
            }

            $parametres->delete();

            $this->clearCache();

            return redirect()->route('admin.parametres.index')
                ->with('success', 'Paramètres supprimés avec succès !');
        } catch (\Exception $e) {
            Log::error('Erreur lors de la suppression des paramètres : ' . $e->getMessage());

            return redirect()->route('admin.parametres.index')
                ->with('error', 'Erreur lors de la suppression des paramètres.');
        }
    }

    /**
     * Paramètres publics du site (frontend).
     */
    public function getPublicSettings()
    {
        try {
            $parametres = ParametresSite::first();

            if (!$parametres) {
                return response()->json([
                    'status'  => false,
                    'message' => 'Paramètres non trouvés',
                ], 404);
            }

            return response()->json([
                'status' => true,
                'data'   => $parametres->only([
                    'nom_site',
                    'slogan',
                    'logo_url',
                    'favicon_url',
                    'email_contact',
                    'telephone',
                    'meta_description',
                ]),
            ], 200);
        } catch (\Exception $e) {
            Log::error('Erreur getPublicSettings : ' . $e->getMessage());

            return response()->json([
                'status'  => false,
                'message' => 'Erreur lors de la récupération des paramètres',
            ], 500);
        }
    }

    /* ===================== OUTILS INTERNES ===================== */

    private function validator(Request $request)
    {
        return Validator::make($request->all(), [
            'nom_site'         => 'required|string|max:150',
            'slogan'           => 'nullable|string|max:255',
            'logo_url'         => 'nullable|image|mimes:jpeg,png,jpg,gif,svg|max:2048',
            'favicon_url'      => 'nullable|image|mimes:jpeg,png,jpg,gif,svg,ico|max:1024',
            'email_contact'    => 'nullable|string|max:150|email',
            'telephone'        => 'nullable|string|max:100',
            'meta_description' => 'nullable|string|max:255',
        ]);
    }

    private function validationFailed(Request $request, $validator)
    {
        if ($request->ajax()) {
            return response()->json([
                'status'  => false,
                'message' => 'Veuillez corriger les erreurs du formulaire.',
                'errors'  => $validator->errors()->toArray(),
            ], 422);
        }

        return redirect()->route('admin.parametres.index')
            ->withErrors($validator)
            ->withInput();
    }

    private function failure(Request $request, string $message)
    {
        if ($request->ajax()) {
            return response()->json(['status' => false, 'message' => $message], 500);
        }

        return redirect()->route('admin.parametres.index')
            ->with('error', $message)
            ->withInput();
    }

    /**
     * Enregistre les fichiers envoyés ; remplace (et supprime) l'ancien si présent.
     */
    private function handleFiles(Request $request, ?ParametresSite $existant = null): array
    {
        $data = [];

        foreach (self::CHAMPS_FICHIERS as $champ => $dossier) {
            if ($request->hasFile($champ)) {
                $path = $request->file($champ)->store($dossier, 'public');
                $data[$champ] = '/storage/' . $path;

                if ($existant) {
                    $this->deleteStoredFile($existant->{$champ});
                }
            }
        }

        return $data;
    }

    private function deleteStoredFile(?string $url): void
    {
        if (!$url || !str_starts_with($url, '/storage/')) {
            return;
        }

        $path = substr($url, strlen('/storage/'));

        if (Storage::disk('public')->exists($path)) {
            Storage::disk('public')->delete($path);
        }
    }

    private function clearCache(): void
    {
        Cache::forget('site.parametres');
        Cache::forget('site.parametres.contact');
    }
}