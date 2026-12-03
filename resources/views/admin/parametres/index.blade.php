<x-admin>
    @section('title', 'Paramètres du Site')

    {{-- Messages flash --}}
    @if(session('success'))
        <div class="alert alert-success alert-dismissible fade show" role="alert">
            <i class="fas fa-check-circle"></i> {{ session('success') }}
            <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
        </div>
    @endif

    @if(session('error'))
        <div class="alert alert-danger alert-dismissible fade show" role="alert">
            <i class="fas fa-exclamation-circle"></i> {{ session('error') }}
            <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
        </div>
    @endif

    @if(session('info'))
        <div class="alert alert-info alert-dismissible fade show" role="alert">
            <i class="fas fa-info-circle"></i> {{ session('info') }}
            <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
        </div>
    @endif

    @if($errors->any())
        <div class="alert alert-danger alert-dismissible fade show" role="alert">
            <i class="fas fa-exclamation-triangle"></i>
            <strong>Erreurs :</strong>
            <ul class="mb-0 mt-1">
                @foreach($errors->all() as $error)
                    <li>{{ $error }}</li>
                @endforeach
            </ul>
            <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
        </div>
    @endif

    {{-- ===================== EN-TÊTE ===================== --}}
    <div class="row mb-4">
        <div class="col-md-12">
            <p class="text-muted">Gérez les informations générales de la plateforme</p>
        </div>
    </div>

    @if(!$parametres)
        <div class="alert alert-warning alert-dismissible fade show" role="alert">
            <i class="fas fa-exclamation-triangle"></i>
            <strong>Aucun paramètre trouvé !</strong> Veuillez créer les paramètres du site.
            <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
        </div>
    @endif

    {{-- ===================== FORMULAIRE ===================== --}}
    <div class="card shadow-lg">
        <div class="card-header bg-primary text-white">
            <h3 class="card-title mb-0">
                <i class="fas fa-edit"></i>
                {{ $parametres ? 'Modifier les paramètres' : 'Ajouter les paramètres' }}
            </h3>
        </div>

        <div class="card-body">
            <form id="parametresForm" method="POST"
                  action="{{ $parametres ? route('admin.parametres.update', $parametres->id) : route('admin.parametres.store') }}"
                  enctype="multipart/form-data">
                @csrf
                @if($parametres)
                    @method('PUT')
                @endif

                <div class="row">
                    {{-- ==================== IDENTITÉ ==================== --}}
                    <div class="col-md-12">
                        <h5 class="fw-bold text-primary border-bottom pb-2 mb-3">
                            <i class="fas fa-info-circle"></i> Informations Générales
                        </h5>
                    </div>

                    <div class="col-md-6 mb-3">
                        <label for="nom_site" class="form-label fw-bold">
                            Nom du site <span class="text-danger">*</span>
                        </label>
                        <input type="text" class="form-control @error('nom_site') is-invalid @enderror"
                               id="nom_site" name="nom_site"
                               value="{{ old('nom_site', $parametres->nom_site ?? '') }}"
                               maxlength="150"
                               placeholder="Ex: SED : Système d’Échange d’Informations de l’AES" required>
                        @error('nom_site')
                            <div class="invalid-feedback">{{ $message }}</div>
                        @enderror
                    </div>

                    <div class="col-md-6 mb-3">
                        <label for="slogan" class="form-label fw-bold">Slogan</label>
                        <input type="text" class="form-control @error('slogan') is-invalid @enderror"
                               id="slogan" name="slogan"
                               value="{{ old('slogan', $parametres->slogan ?? '') }}"
                               maxlength="255"
                               placeholder="Ex: Échanges sécurisés entre les États de l’AES">
                        @error('slogan')
                            <div class="invalid-feedback">{{ $message }}</div>
                        @enderror
                    </div>

                    <div class="col-md-6 mb-3">
                        <label for="logo_url" class="form-label fw-bold">Logo du site</label>
                        <input type="file" class="form-control @error('logo_url') is-invalid @enderror"
                               id="logo_url" name="logo_url" accept="image/*">
                        @error('logo_url')
                            <div class="invalid-feedback">{{ $message }}</div>
                        @enderror
                        @if($parametres && $parametres->logo_url)
                            <div class="mt-2">
                                <img src="{{ asset($parametres->logo_url) }}" alt="Logo" style="max-height: 80px;" class="border rounded p-1">
                                <small class="text-muted d-block">Logo actuel</small>
                            </div>
                        @endif
                    </div>

                    <div class="col-md-6 mb-3">
                        <label for="favicon_url" class="form-label fw-bold">Favicon</label>
                        <input type="file" class="form-control @error('favicon_url') is-invalid @enderror"
                               id="favicon_url" name="favicon_url" accept="image/*">
                        @error('favicon_url')
                            <div class="invalid-feedback">{{ $message }}</div>
                        @enderror
                        @if($parametres && $parametres->favicon_url)
                            <div class="mt-2">
                                <img src="{{ asset($parametres->favicon_url) }}" alt="Favicon" style="max-height: 40px;" class="border rounded p-1">
                                <small class="text-muted d-block">Favicon actuel</small>
                            </div>
                        @endif
                    </div>

                    <div class="col-md-12 mb-3">
                        <label for="meta_description" class="form-label fw-bold">Meta Description (SEO)</label>
                        <textarea class="form-control @error('meta_description') is-invalid @enderror"
                                  id="meta_description" name="meta_description" rows="2" maxlength="255"
                                  placeholder="Description pour le référencement (max 255 caractères)">{{ old('meta_description', $parametres->meta_description ?? '') }}</textarea>
                        @error('meta_description')
                            <div class="invalid-feedback">{{ $message }}</div>
                        @enderror
                        <small class="text-muted">Maximum 255 caractères</small>
                    </div>

                    {{-- ==================== SUPPORT TECHNIQUE ==================== --}}
                    <div class="col-md-12 mt-4">
                        <h5 class="fw-bold text-primary border-bottom pb-2 mb-3">
                            <i class="fas fa-headset"></i> Support technique
                        </h5>
                    </div>

                    <div class="col-md-6 mb-3">
                        <label for="email_contact" class="form-label fw-bold">Email de contact</label>
                        <input type="email" class="form-control @error('email_contact') is-invalid @enderror"
                               id="email_contact" name="email_contact"
                               value="{{ old('email_contact', $parametres->email_contact ?? '') }}"
                               maxlength="150"
                               placeholder="Ex: dgti@securite.gov.bf">
                        @error('email_contact')
                            <div class="invalid-feedback">{{ $message }}</div>
                        @enderror
                    </div>

                    <div class="col-md-6 mb-3">
                        <label for="telephone" class="form-label fw-bold">Téléphone</label>
                        <input type="text" class="form-control @error('telephone') is-invalid @enderror"
                               id="telephone" name="telephone"
                               value="{{ old('telephone', $parametres->telephone ?? '') }}"
                               maxlength="100"
                               placeholder="Ex: (+226) 25 41 90 83">
                        @error('telephone')
                            <div class="invalid-feedback">{{ $message }}</div>
                        @enderror
                    </div>

                    {{-- ==================== DERNIÈRE MODIFICATION ==================== --}}
                    @if($parametres && $parametres->updatedBy)
                        <div class="col-12 mt-3">
                            <hr>
                            <p class="text-muted mb-0">
                                <i class="fas fa-user-edit"></i>
                                Dernière modification par : <strong>{{ $parametres->updatedBy->name ?? 'Inconnu' }}</strong>
                                <span class="mx-2">|</span>
                                <i class="fas fa-calendar-alt"></i>
                                {{ $parametres->updated_at ? $parametres->updated_at->format('d/m/Y à H:i') : 'Non défini' }}
                            </p>
                        </div>
                    @endif

                    {{-- ==================== BOUTONS ==================== --}}
                    <div class="col-12 mt-4">
                        <hr>
                        <div class="d-flex justify-content-end gap-2">
                            <button type="reset" class="btn btn-secondary">
                                <i class="fas fa-undo"></i> Réinitialiser
                            </button>
                            <button type="submit" class="btn btn-primary fw-bold">
                                <i class="fas fa-save"></i>
                                {{ $parametres ? 'Mettre à jour' : 'Enregistrer' }}
                            </button>
                        </div>
                    </div>
                </div>
            </form>
        </div>
    </div>

    {{-- ==================== CONTENEUR TOAST ==================== --}}
    <div id="toastContainer" style="position: fixed; top: 20px; right: 20px; z-index: 9999;"></div>

    {{-- ==================== CSS ==================== --}}
    @section('css')
        <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css">
        <style>
            .pagetitle h1,
            .page-title,
            .content-header h1,
            h1.page-title {
                color: #fff !important;
            }
            .form-label { font-weight: 600; }
            .card { border-radius: 10px; overflow: hidden; }
            .card-header { border-bottom: 3px solid rgba(255,255,255,0.2); }
            .border-bottom { border-bottom: 2px solid #dee2e6 !important; }
            .text-primary { color: #0d6efd !important; }
            .btn-primary {
                background: linear-gradient(135deg, #0d6efd, #0a58ca);
                border: none;
            }
            .btn-primary:hover {
                background: linear-gradient(135deg, #0a58ca, #084298);
            }
            .alert { border-radius: 10px; }
        </style>
    @endsection

    {{-- ==================== JS ==================== --}}
    @section('js')
    <script src="https://code.jquery.com/jquery-3.7.0.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>

    <script>
        $.ajaxSetup({
            headers: { 'X-CSRF-TOKEN': $('meta[name="csrf-token"]').attr('content') }
        });

        $(function () {
            const libelleBouton = '<i class="fas fa-save"></i> {{ $parametres ? "Mettre à jour" : "Enregistrer" }}';

            /* ===================== SOUMISSION FORMULAIRE ===================== */
            $('#parametresForm').on('submit', function (e) {
                e.preventDefault();

                let csrfToken = $('input[name="_token"]').val() || $('meta[name="csrf-token"]').attr('content');

                let formData = new FormData(this);
                formData.append('_token', csrfToken);

                let url = $(this).attr('action');
                // Toujours POST : la vraie méthode (PUT) passe par le champ caché `_method`.
                let submitBtn = $(this).find('button[type="submit"]');
                submitBtn.prop('disabled', true).html('<i class="fas fa-spinner fa-spin"></i> En cours...');

                $.ajax({
                    url: url,
                    type: 'POST',
                    data: formData,
                    processData: false,
                    contentType: false,
                    headers: { 'X-CSRF-TOKEN': csrfToken },
                    success: function (response) {
                        let message = (response && response.message)
                            ? response.message
                            : 'Paramètres enregistrés avec succès !';
                        showToast(message, 'success');
                        submitBtn.prop('disabled', false).html(libelleBouton);
                    },
                    error: function (xhr) {
                        if (xhr.status === 419) {
                            showToast('La session a expiré. Veuillez rafraîchir la page et réessayer.', 'error');
                            setTimeout(() => location.reload(), 2000);
                            return;
                        }

                        let errors = xhr.responseJSON?.errors || xhr.responseJSON?.message || 'Erreur lors de l\'enregistrement !';

                        if (typeof errors === 'object') {
                            let errorMessages = '';
                            $.each(errors, function (key, value) {
                                errorMessages += '• ' + value[0] + '\n';
                            });
                            showToast(errorMessages, 'error');
                        } else {
                            showToast(errors, 'error');
                        }

                        submitBtn.prop('disabled', false).html(libelleBouton);
                    }
                });
            });

            /* ===================== TOAST ===================== */
            function showToast(message, type = 'success') {
                let colors = {
                    success: 'bg-success text-white',
                    error: 'bg-danger text-white',
                    info: 'bg-info text-white',
                    warning: 'bg-warning text-dark'
                };
                let icon = {
                    success: 'fa-check-circle',
                    error: 'fa-exclamation-circle',
                    info: 'fa-info-circle',
                    warning: 'fa-exclamation-triangle'
                };

                let formattedMessage = $('<div>').text(message).html().replace(/\n/g, '<br>');

                let toast = $(`
                    <div class="${colors[type]} p-3 mb-2 rounded shadow-lg" role="alert" style="display:none; min-width: 300px; border-radius: 8px; opacity: 1;">
                        <div class="d-flex align-items-start">
                            <div class="me-2 fs-5"><i class="fas ${icon[type]}"></i></div>
                            <div class="flex-grow-1">${formattedMessage}</div>
                            <button type="button" class="btn-close btn-close-white ms-3" aria-label="Close"></button>
                        </div>
                    </div>
                `);

                $('#toastContainer').append(toast);
                toast.fadeIn(300);

                toast.on('click', '.btn-close', function () {
                    toast.fadeOut(300, function () { $(this).remove(); });
                });

                setTimeout(() => {
                    toast.fadeOut(300, function () { $(this).remove(); });
                }, 5000);
            }
        });
    </script>
    @endsection
</x-admin>