<!DOCTYPE html>
<html lang="fr">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SEI - Système d'Échange d'Informations | Portail sécurisé</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0-beta3/css/all.min.css">
    <style>
        /* Charte SED : modifiez ces variables pour changer toute la palette */
        :root {
            --sed-accent: #00d4ff;
            --sed-accent-rgb: 0, 212, 255;
            --sed-accent-2: #007bff;
            --sed-bg-1: #0a192f;
            --sed-bg-2: #020c1b;
            --sed-text: #e6f1ff;
            --sed-muted: #7a9cc0;
            --sed-dim: #4a6a99;
            --logo: 360px;                       /* taille du logo */
            --stage: calc(var(--logo) * 1.22);   /* scène : logo + anneaux autour */
        }

        /* Permet d'animer l'angle du dégradé de bordure */
        @property --angle {
            syntax: '<angle>';
            initial-value: 0deg;
            inherits: false;
        }

        * { margin: 0; padding: 0; box-sizing: border-box; }

        body {
            background: radial-gradient(circle at 20% 30%, var(--sed-bg-1), var(--sed-bg-2));
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 24px 0;
            font-family: 'Segoe UI', 'Rajdhani', sans-serif;
            color: var(--sed-text);
            position: relative;
            overflow-x: hidden;
        }

        /* =====================================================
           FOND : aurore, grille, réseau de points, lueur du curseur
           ===================================================== */
        .aurora { position: fixed; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; }

        .aurora span {
            position: absolute;
            border-radius: 50%;
            filter: blur(90px);
            opacity: .38;
        }

        .aurora .a1 { width: 520px; height: 520px; top: -160px; left: -120px; background: #0066ff; animation: drift1 18s ease-in-out infinite alternate; }
        .aurora .a2 { width: 460px; height: 460px; bottom: -180px; right: -100px; background: #00d4ff; animation: drift2 22s ease-in-out infinite alternate; }
        .aurora .a3 { width: 380px; height: 380px; top: 35%; left: 55%; background: #5b2bff; opacity: .22; animation: drift3 26s ease-in-out infinite alternate; }

        @keyframes drift1 { to { transform: translate(180px, 120px) scale(1.2); } }
        @keyframes drift2 { to { transform: translate(-160px, -110px) scale(1.15); } }
        @keyframes drift3 { to { transform: translate(-220px, 90px) scale(.85); } }

        .bg-grid {
            position: fixed;
            inset: 0;
            z-index: 0;
            pointer-events: none;
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='100'%3E%3Cpath d='M30 0 L60 16 L60 50 L30 66 L0 50 L0 16 Z' fill='none' stroke='rgba(0,212,255,0.035)' stroke-width='1'/%3E%3Cpath d='M30 66 L60 82 L60 100' fill='none' stroke='rgba(0,212,255,0.035)' stroke-width='1'/%3E%3Cpath d='M30 66 L0 82 L0 100' fill='none' stroke='rgba(0,212,255,0.035)' stroke-width='1'/%3E%3C/svg%3E");
        }

        #net { position: fixed; inset: 0; z-index: 1; pointer-events: none; }

        .cursor-glow {
            position: fixed;
            top: 0; left: 0;
            width: 460px; height: 460px;
            margin: -230px 0 0 -230px;
            z-index: 2;
            pointer-events: none;
            border-radius: 50%;
            background: radial-gradient(circle, rgba(var(--sed-accent-rgb), .13), transparent 65%);
            mix-blend-mode: screen;
            opacity: 0;
            transition: opacity .4s;
        }

        .scan-line {
            position: fixed;
            top: 0; left: 0;
            width: 100%; height: 2px;
            z-index: 1;
            pointer-events: none;
            background: linear-gradient(90deg, transparent, var(--sed-accent), var(--sed-accent), transparent);
            animation: scanMove 7s linear infinite;
            opacity: .5;
        }

        @keyframes scanMove {
            0% { top: 0; opacity: 0; }
            10% { opacity: .7; }
            90% { opacity: .5; }
            100% { top: 100%; opacity: 0; }
        }

        /* =====================================================
           CARTE PAYSAGE : bordure lumineuse tournante, inclinaison 3D
           ===================================================== */
        .login-card {
            --rx: 0deg;
            --ry: 0deg;
            width: min(1040px, 94vw);
            min-height: 600px;
            display: grid;
            grid-template-columns: 1.08fr 1fr;
            position: relative;
            z-index: 10;
            overflow: hidden;
            background: rgba(10, 25, 47, .86);
            border: 1px solid rgba(var(--sed-accent-rgb), .18);
            border-radius: 22px;
            backdrop-filter: blur(14px);
            -webkit-backdrop-filter: blur(14px);
            transform: perspective(1500px) rotateX(var(--rx)) rotateY(var(--ry));
            transition: transform .25s ease-out;
            animation: cardIn .9s cubic-bezier(.2, .8, .2, 1) backwards, cardGlow 5s ease-in-out 1s infinite;
        }

        /* États : succès (vert) à l'envoi, erreur (rouge) si refus : toute la carte change de couleur */
        .login-card.ok { --sed-accent: #00e676; --sed-accent-rgb: 0, 230, 118; --sed-accent-2: #00b36b; }
        .login-card.err { --sed-accent: #ff4d5e; --sed-accent-rgb: 255, 77, 94; --sed-accent-2: #d6293b; }

        @keyframes cardIn {
            from { opacity: 0; transform: perspective(1500px) translateY(40px) scale(.96); }
            to { opacity: 1; transform: perspective(1500px) translateY(0) scale(1); }
        }

        @keyframes cardGlow {
            0%, 100% { box-shadow: 0 30px 70px rgba(0, 0, 0, .55), 0 0 40px rgba(var(--sed-accent-rgb), .10); }
            50% { box-shadow: 0 30px 70px rgba(0, 0, 0, .55), 0 0 80px rgba(var(--sed-accent-rgb), .26); }
        }

        /* Bordure en dégradé qui tourne autour de la carte */
        .login-card::before {
            content: "";
            position: absolute;
            inset: 0;
            padding: 1.5px;
            border-radius: inherit;
            pointer-events: none;
            z-index: 6;
            background: conic-gradient(from var(--angle), transparent 0 52%, var(--sed-accent) 72%, #ffffff 78%, var(--sed-accent-2) 88%, transparent 100%);
            -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
            -webkit-mask-composite: xor;
            mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
            animation: rotAngle 6s linear infinite;
        }

        @keyframes rotAngle { to { --angle: 360deg; } }

        /* Reflet qui suit la souris */
        .glare {
            position: absolute;
            inset: 0;
            z-index: 5;
            pointer-events: none;
            opacity: 0;
            transition: opacity .3s;
            background: radial-gradient(520px circle at var(--gx, 50%) var(--gy, 0%), rgba(255, 255, 255, .07), transparent 55%);
        }

        .login-card:hover .glare { opacity: 1; }

        /* =====================================================
           PANNEAU GAUCHE : identité
           ===================================================== */
        .brand-panel {
            position: relative;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            text-align: center;
            padding: 46px 30px 28px;
            background:
                radial-gradient(circle at 50% 36%, rgba(var(--sed-accent-rgb), .16), transparent 62%),
                linear-gradient(160deg, #0d2342 0%, #07142a 100%);
            border-right: 1px solid rgba(var(--sed-accent-rgb), .2);
            overflow: hidden;
            transition: background .6s;
        }

        .brand-panel::before {
            content: "";
            position: absolute;
            inset: 0;
            pointer-events: none;
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='100'%3E%3Cpath d='M30 0 L60 16 L60 50 L30 66 L0 50 L0 16 Z' fill='none' stroke='rgba(0,212,255,0.05)' stroke-width='1'/%3E%3C/svg%3E");
        }

        .brand-panel > * { position: relative; }

        .sys-line {
            position: absolute;
            top: 18px; left: 22px;
            display: flex;
            align-items: center;
            gap: 8px;
            font-size: 9px;
            letter-spacing: .18em;
            color: var(--sed-muted);
            animation: fadeIn .8s ease .8s backwards;
        }

        .sys-line .dot {
            width: 7px; height: 7px;
            border-radius: 50%;
            background: #00e676;
            box-shadow: 0 0 8px #00e676;
            animation: blink 1.6s ease-in-out infinite;
        }

        .sys-line b { color: var(--sed-accent); font-weight: 600; font-variant-numeric: tabular-nums; }

        /* ---------- Scène du logo : cadran, radar, ondes, orbites, scan ---------- */
        .logo-stage {
            position: relative;
            width: var(--stage);
            height: var(--stage);
            flex-shrink: 0;
            transition: transform .2s ease-out;
            animation: zoomIn 1s cubic-bezier(.2, .8, .2, 1) .25s backwards;
        }

        .logo-stage::before {
            content: "";
            position: absolute;
            inset: 10%;
            border-radius: 50%;
            background: radial-gradient(circle, rgba(var(--sed-accent-rgb), .24), transparent 68%);
            animation: breathe 4s ease-in-out infinite;
        }

        /* Graduations façon cadran, qui tournent lentement */
        .ticks {
            position: absolute;
            inset: 0;
            border-radius: 50%;
            background: repeating-conic-gradient(rgba(var(--sed-accent-rgb), .5) 0 .5deg, transparent .5deg 5deg);
            -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 9px), #000 calc(100% - 8px));
            mask: radial-gradient(farthest-side, transparent calc(100% - 9px), #000 calc(100% - 8px));
            opacity: .75;
            animation: spin 70s linear infinite reverse;
        }

        .ticks.t2 {
            background: repeating-conic-gradient(rgba(var(--sed-accent-rgb), .95) 0 1deg, transparent 1deg 30deg);
            -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 15px), #000 calc(100% - 14px));
            mask: radial-gradient(farthest-side, transparent calc(100% - 15px), #000 calc(100% - 14px));
            opacity: 1;
        }

        .radar {
            position: absolute;
            inset: 12%;
            border-radius: 50%;
            background: conic-gradient(from 0deg, transparent 0 66%, rgba(var(--sed-accent-rgb), .32) 100%);
            animation: spin 5s linear infinite;
        }

        .pulse {
            position: absolute;
            inset: 16%;
            border-radius: 50%;
            border: 1.5px solid rgba(var(--sed-accent-rgb), .55);
            opacity: 0;
            animation: ripple 4.5s ease-out infinite;
        }

        .pulse.p2 { animation-delay: 1.5s; }
        .pulse.p3 { animation-delay: 3s; }

        .orbit {
            position: absolute;
            border-radius: 50%;
            border: 1px dashed rgba(var(--sed-accent-rgb), .22);
            animation: spin 11s linear infinite;
        }

        .orbit::before {
            content: "";
            position: absolute;
            top: -4px; left: 50%;
            width: 8px; height: 8px;
            margin-left: -4px;
            border-radius: 50%;
            background: var(--sed-accent);
            box-shadow: 0 0 12px var(--sed-accent), 0 0 24px rgba(var(--sed-accent-rgb), .6);
        }

        .orbit.o1 { inset: 10%; }

        .orbit.o2 {
            inset: 5%;
            animation-duration: 17s;
            animation-direction: reverse;
            border-color: rgba(0, 123, 255, .22);
        }

        .orbit.o2::before {
            width: 6px; height: 6px;
            margin-left: -3px; top: -3px;
            background: var(--sed-accent-2);
            box-shadow: 0 0 12px var(--sed-accent-2);
        }

        /* Logo : 360 px (variable --logo) */
        .logo-box {
            position: absolute;
            inset: 0;
            margin: auto;
            width: var(--logo);
            height: var(--logo);
            display: flex;
            align-items: center;
            justify-content: center;
        }

        .logo-box img {
            max-width: 100%;
            max-height: 100%;
            object-fit: contain;
            filter: drop-shadow(0 0 20px rgba(var(--sed-accent-rgb), .55));
            animation: logoFloat 5s ease-in-out infinite;
            transition: filter .3s;
        }

        .logo-box img:hover { filter: drop-shadow(0 0 32px rgba(var(--sed-accent-rgb), .9)); }

        .scan {
            position: absolute;
            left: 14%; right: 14%;
            height: 2px;
            background: linear-gradient(90deg, transparent, rgba(var(--sed-accent-rgb), .95), transparent);
            box-shadow: 0 0 14px var(--sed-accent);
            animation: scanDown 3.6s ease-in-out infinite;
            pointer-events: none;
        }

        @keyframes scanDown {
            0% { top: 14%; opacity: 0; }
            15% { opacity: 1; }
            85% { opacity: 1; }
            100% { top: 86%; opacity: 0; }
        }

        /* À l'envoi : tout s'accélère */
        .login-card.ok .radar { animation-duration: .9s; }
        .login-card.ok .orbit { animation-duration: 3s; }
        .login-card.ok .ticks { animation-duration: 12s; }
        .login-card.ok .scan { animation-duration: .9s; }

        .brand-title {
            margin-top: 8px;
            font-size: 36px;
            font-weight: 700;
            letter-spacing: .38em;
            padding-left: .38em; /* compense l'espacement des lettres pour centrer */
            text-transform: uppercase;
            cursor: default;
            background: linear-gradient(90deg, var(--sed-accent), #ffffff, var(--sed-accent));
            background-size: 200% 100%;
            -webkit-background-clip: text;
            background-clip: text;
            -webkit-text-fill-color: transparent;
            animation: inLeft .7s ease .5s backwards, shimmer 4s linear 1.3s infinite;
        }

        .brand-sub {
            margin-top: 4px;
            min-height: 1.4em;
            font-size: 11px;
            letter-spacing: .26em;
            color: var(--sed-muted);
            text-transform: uppercase;
        }

        .brand-sub.typing::after {
            content: "";
            display: inline-block;
            width: 2px; height: 1em;
            margin-left: 4px;
            vertical-align: -2px;
            background: var(--sed-accent);
            animation: blink .8s steps(1) infinite;
        }

        /* Messages de confiance qui défilent */
        .ticker {
            position: relative;
            width: 100%;
            height: 34px;
            margin-top: 14px;
            animation: fadeIn .8s ease 1.1s backwards;
        }

        .tk {
            position: absolute;
            inset: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 12px;
            font-size: 12px;
            letter-spacing: .05em;
            color: #b9cfe8;
            opacity: 0;
            transform: translateY(12px);
            transition: opacity .6s, transform .6s;
        }

        .tk.on { opacity: 1; transform: none; }

        .tk i {
            width: 28px; height: 28px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            border-radius: 8px;
            font-size: 12px;
            color: var(--sed-accent);
            background: rgba(var(--sed-accent-rgb), .1);
            border: 1px solid rgba(var(--sed-accent-rgb), .25);
        }

        .tk-dots { display: flex; gap: 6px; justify-content: center; margin-top: 8px; animation: fadeIn .8s ease 1.2s backwards; }
        .tk-dots span { width: 6px; height: 6px; border-radius: 50%; background: rgba(var(--sed-accent-rgb), .22); transition: all .4s; }
        .tk-dots span.on { width: 20px; border-radius: 4px; background: var(--sed-accent); }

        /* Technologies de chiffrement (celles réellement utilisées par echange.js) */
        .chips { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; margin-top: 14px; }

        .chips span {
            padding: 4px 10px;
            font-size: 9px;
            letter-spacing: .1em;
            text-transform: uppercase;
            color: #8fb4d8;
            border: 1px solid rgba(var(--sed-accent-rgb), .28);
            border-radius: 20px;
            background: rgba(var(--sed-accent-rgb), .06);
            transition: all .25s;
            animation: inUp .6s ease backwards;
        }

        .chips span:nth-child(1) { animation-delay: 1.3s; }
        .chips span:nth-child(2) { animation-delay: 1.4s; }
        .chips span:nth-child(3) { animation-delay: 1.5s; }
        .chips span:nth-child(4) { animation-delay: 1.6s; }
        .chips span:hover { color: #fff; border-color: var(--sed-accent); box-shadow: 0 0 12px rgba(var(--sed-accent-rgb), .35); transform: translateY(-2px); }

        /* =====================================================
           PANNEAU DROIT : connexion
           ===================================================== */
        .form-panel {
            position: relative;
            display: flex;
            flex-direction: column;
            justify-content: center;
            padding: 44px 52px;
        }

        .form-panel::before {
            content: "";
            position: absolute;
            top: 0; left: -40%;
            width: 40%; height: 2px;
            background: linear-gradient(90deg, transparent, var(--sed-accent), transparent);
            animation: sweep 4s ease-in-out infinite;
            pointer-events: none;
        }

        .form-panel.shake { animation: shake .5s; }

        .corner { position: absolute; width: 26px; height: 26px; border: 0 solid var(--sed-accent); opacity: .4; animation: cornerPulse 3s ease-in-out infinite; }
        .corner-tr { top: 16px; right: 16px; border-width: 2px 2px 0 0; }
        .corner-br { bottom: 16px; right: 16px; border-width: 0 2px 2px 0; }

        .form-head { animation: inRight .6s ease .3s backwards; }
        .form-head h2 { font-size: 28px; font-weight: 700; color: #fff; letter-spacing: .02em; }
        .form-head p { margin-top: 4px; font-size: 13px; color: var(--sed-muted); }

        .status {
            display: inline-flex;
            align-items: center;
            gap: 7px;
            margin: 16px 0 26px;
            font-size: 10px;
            letter-spacing: .1em;
            color: #00e676;
            padding: 6px 12px;
            background: rgba(0, 230, 118, .08);
            border: 1px solid rgba(0, 230, 118, .22);
            border-radius: 30px;
            align-self: flex-start;
            animation: inRight .6s ease .45s backwards;
        }

        .status i { font-size: 7px; animation: blink 1.4s ease-in-out infinite; }

        /* Champs à étiquette flottante */
        .field { position: relative; margin-bottom: 22px; }
        .f1 { animation: inRight .6s ease .55s backwards; }
        .f2 { animation: inRight .6s ease .65s backwards; }

        .field .ic {
            position: absolute;
            left: 16px; top: 50%;
            transform: translateY(-50%);
            font-size: 14px;
            color: var(--sed-dim);
            z-index: 2;
            transition: color .25s, transform .25s;
        }

        .field input {
            width: 100%;
            padding: 24px 46px 9px 46px;
            font-size: 14px;
            color: var(--sed-text);
            background: rgba(15, 31, 61, .85);
            border: 1px solid rgba(var(--sed-accent-rgb), .2);
            border-radius: 12px;
            outline: none;
            transition: border-color .3s, background .3s, box-shadow .3s;
        }

        .field input:focus {
            background: rgba(20, 40, 70, .95);
            border-color: var(--sed-accent);
            box-shadow: 0 0 0 3px rgba(var(--sed-accent-rgb), .10), 0 0 18px rgba(var(--sed-accent-rgb), .18);
            color: #fff;
        }

        .field label {
            position: absolute;
            left: 46px; top: 50%;
            transform: translateY(-50%);
            font-size: 13px;
            color: rgba(122, 156, 192, .75);
            pointer-events: none;
            transition: all .22s ease;
        }

        .field input:focus + label,
        .field input:not(:placeholder-shown) + label,
        .field input:-webkit-autofill + label {
            top: 11px;
            transform: none;
            font-size: 9.5px;
            font-weight: 600;
            letter-spacing: .15em;
            text-transform: uppercase;
            color: var(--sed-accent);
        }

        .field:focus-within .ic { color: var(--sed-accent); transform: translateY(-50%) scale(1.15); }

        /* Trait lumineux qui se déploie sous le champ actif */
        .field .bar {
            position: absolute;
            left: 12px; right: 12px; bottom: 0;
            height: 2px;
            border-radius: 2px;
            background: linear-gradient(90deg, var(--sed-accent), var(--sed-accent-2));
            transform: scaleX(0);
            transform-origin: left;
            transition: transform .4s ease;
        }

        .field input:focus ~ .bar { transform: scaleX(1); }

        .field input:-webkit-autofill {
            -webkit-box-shadow: 0 0 0 1000px #0f1f3d inset;
            -webkit-text-fill-color: #fff;
            caret-color: #fff;
        }

        .toggle-pass {
            position: absolute;
            right: 6px; top: 50%;
            transform: translateY(-50%);
            width: 38px; height: 38px;
            border: 0;
            background: transparent;
            color: var(--sed-dim);
            border-radius: 8px;
            cursor: pointer;
            z-index: 2;
            transition: color .2s, background .2s;
        }

        .toggle-pass:hover { color: var(--sed-accent); background: rgba(var(--sed-accent-rgb), .08); }

        .caps {
            position: absolute;
            left: 4px; bottom: -17px;
            font-size: 10px;
            letter-spacing: .06em;
            color: #ffb300;
            opacity: 0;
            transform: translateY(-4px);
            transition: all .25s;
            pointer-events: none;
        }

        .caps.on { opacity: 1; transform: none; }

        .form-options {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin: 4px 0 24px;
            animation: inRight .6s ease .75s backwards;
        }

        .checkbox-custom { display: flex; align-items: center; gap: 8px; cursor: pointer; }
        .checkbox-custom input { width: 16px; height: 16px; cursor: pointer; accent-color: var(--sed-accent); }
        .checkbox-custom span { color: var(--sed-muted); letter-spacing: .05em; font-size: 11px; }

        .forgot-link { color: var(--sed-accent); text-decoration: none; font-size: 11px; letter-spacing: .04em; transition: opacity .2s; }
        .forgot-link:hover { opacity: .7; text-decoration: underline; }

        .btn-login {
            position: relative;
            overflow: hidden;
            border: none;
            border-radius: 12px;
            padding: 15px;
            font-weight: 700;
            letter-spacing: .16em;
            text-transform: uppercase;
            font-size: 13px;
            color: #fff;
            background: linear-gradient(135deg, var(--sed-accent), var(--sed-accent-2));
            background-size: 200% 200%;
            transition: transform .25s ease-out, box-shadow .3s;
            animation: inRight .6s ease .85s backwards, btnPulse 2.8s ease-out 1.7s infinite, gradShift 6s ease-in-out infinite;
        }

        .btn-login::before {
            content: '';
            position: absolute;
            top: 0; left: -100%;
            width: 100%; height: 100%;
            background: linear-gradient(90deg, transparent, rgba(255, 255, 255, .25), transparent);
            transition: left .5s;
        }

        .btn-login:hover::before { left: 100%; }
        .btn-login:hover { box-shadow: 0 10px 28px rgba(var(--sed-accent-rgb), .42); color: #fff; }
        .btn-login:active { transform: scale(.98) !important; }

        .btn-login .lbl { position: relative; display: inline-flex; align-items: center; gap: 9px; }
        .btn-login .lbl i { transition: transform .3s; }
        .btn-login:hover .lbl i { transform: translateX(4px); }

        .ripple-dot {
            position: absolute;
            border-radius: 50%;
            background: rgba(255, 255, 255, .45);
            transform: scale(0);
            animation: rippleBtn .6s linear;
            pointer-events: none;
        }

        .footer {
            margin-top: 26px;
            padding-top: 16px;
            border-top: 1px solid rgba(var(--sed-accent-rgb), .12);
            text-align: center;
            font-size: 10px;
            color: var(--sed-dim);
            letter-spacing: .08em;
            animation: fadeIn .8s ease 1s backwards;
        }

        .footer a { color: var(--sed-accent); text-decoration: none; margin: 0 8px; }
        .footer a:hover { text-decoration: underline; }
        .footer .ver { margin-top: 6px; font-size: 9px; }

        .alert-custom {
            background: rgba(220, 38, 38, .1);
            border: 1px solid rgba(220, 38, 38, .3);
            border-left: 3px solid #dc2626;
            border-radius: 8px;
            padding: 10px 14px;
            margin-bottom: 20px;
            font-size: 12px;
            color: #f87171;
            display: flex;
            align-items: center;
            gap: 10px;
            transition: opacity .5s;
        }

        /* =====================================================
           ÉCRAN D'AUTHENTIFICATION
           ===================================================== */
        .loader-overlay {
            position: fixed; inset: 0;
            background: rgba(2, 12, 27, .94);
            z-index: 1000;
            display: none;
            justify-content: center;
            align-items: center;
            flex-direction: column;
            gap: 18px;
        }

        .ld-ring { position: relative; width: 84px; height: 84px; display: flex; align-items: center; justify-content: center; }
        .ld-ring i { font-size: 26px; color: #00e676; animation: breathe 1.8s ease-in-out infinite; }

        .spinner {
            position: absolute; inset: 0;
            border: 3px solid rgba(0, 230, 118, .18);
            border-top-color: #00e676;
            border-radius: 50%;
            animation: spin 1s linear infinite;
        }

        .loader-text { color: #00e676; font-size: 12px; letter-spacing: .22em; text-transform: uppercase; }
        .ld-step { min-height: 1.3em; font-size: 11px; letter-spacing: .12em; color: var(--sed-muted); }

        .ld-bar { width: 240px; height: 3px; border-radius: 3px; background: rgba(0, 230, 118, .15); overflow: hidden; }
        .ld-bar span { display: block; height: 100%; width: 0; background: linear-gradient(90deg, #00e676, #00b36b); animation: fillBar 3.2s ease-out forwards; }

        /* =====================================================
           KEYFRAMES COMMUNES
           ===================================================== */
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes inLeft { from { opacity: 0; transform: translateX(-28px); } to { opacity: 1; transform: none; } }
        @keyframes inRight { from { opacity: 0; transform: translateX(28px); } to { opacity: 1; transform: none; } }
        @keyframes inUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
        @keyframes zoomIn { from { opacity: 0; transform: scale(.65); } to { opacity: 1; transform: none; } }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes logoFloat { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-9px); } }
        @keyframes shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
        @keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: .2; } }
        @keyframes breathe { 0%, 100% { opacity: .75; transform: scale(1); } 50% { opacity: 1; transform: scale(1.06); } }
        @keyframes ripple { 0% { transform: scale(.8); opacity: .55; } 100% { transform: scale(1.3); opacity: 0; } }
        @keyframes cornerPulse { 0%, 100% { opacity: .25; } 50% { opacity: .75; } }
        @keyframes sweep { from { left: -40%; } to { left: 100%; } }
        @keyframes gradShift { 0%, 100% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } }
        @keyframes rippleBtn { to { transform: scale(4); opacity: 0; } }
        @keyframes fillBar { to { width: 96%; } }

        @keyframes btnPulse {
            0% { box-shadow: 0 0 0 0 rgba(var(--sed-accent-rgb), .45); }
            70% { box-shadow: 0 0 0 14px rgba(var(--sed-accent-rgb), 0); }
            100% { box-shadow: 0 0 0 0 rgba(var(--sed-accent-rgb), 0); }
        }

        @keyframes shake {
            10%, 90% { transform: translateX(-2px); }
            20%, 80% { transform: translateX(4px); }
            30%, 50%, 70% { transform: translateX(-7px); }
            40%, 60% { transform: translateX(7px); }
        }

        /* =====================================================
           RESPONSIVE
           ===================================================== */
        /* Écrans peu hauts (portables) : logo réduit pour que la carte tienne à l'écran */
        @media (min-width: 901px) and (max-height: 780px) {
            :root { --logo: 300px; }
        }

        @media (max-width: 900px) {
            :root { --logo: 190px; }
            .login-card { grid-template-columns: 1fr; width: min(480px, 94vw); min-height: 0; transform: none !important; }
            .brand-panel { padding: 44px 22px 20px; border-right: 0; border-bottom: 1px solid rgba(var(--sed-accent-rgb), .2); }
            .brand-title { font-size: 28px; }
            .ticker, .tk-dots, .chips, .cursor-glow { display: none; }
            .form-panel { padding: 30px 26px; }
        }

        @media (prefers-reduced-motion: reduce) {
            *, *::before, *::after { animation: none !important; transition: none !important; }
            #net, .cursor-glow { display: none; }
        }
    </style>
</head>

<body>

    {{-- Fond --}}
    <div class="aurora"><span class="a1"></span><span class="a2"></span><span class="a3"></span></div>
    <div class="bg-grid"></div>
    <canvas id="net" aria-hidden="true"></canvas>
    <div class="cursor-glow" id="cursorGlow"></div>
    <div class="scan-line"></div>

    {{-- Écran d'authentification --}}
    <div id="loader" class="loader-overlay" role="status" aria-live="polite">
        <div class="ld-ring">
            <div class="spinner"></div>
            <i class="fas fa-shield-halved"></i>
        </div>
        <div class="loader-text">AUTHENTIFICATION EN COURS...</div>
        <div class="ld-step" id="ldStep">Vérification des identifiants</div>
        <div class="ld-bar"><span></span></div>
    </div>

    <main class="login-card" id="card">
        <div class="glare"></div>

        {{-- ===== Gauche : identité ===== --}}
        <section class="brand-panel">
            <div class="sys-line"><i class="dot"></i> SYSTÈME OPÉRATIONNEL · <b id="clock">--:--:--</b></div>

            <div class="logo-stage" id="stage">
                <span class="ticks"></span>
                <span class="ticks t2"></span>
                <span class="radar"></span>
                <span class="pulse"></span>
                <span class="pulse p2"></span>
                <span class="pulse p3"></span>
                <span class="orbit o1"></span>
                <span class="orbit o2"></span>
                <div class="logo-box">
                    <img src="{{ asset('images/logo.png') }}" alt="Logo SED"
                        onerror="this.src='https://placehold.co/360x360/0a192f/00d4ff?text=SEI'">
                </div>
                <span class="scan"></span>
            </div>

            <div class="brand-title" id="titre">AES 24/7</div>
            <div class="brand-sub" id="sub">Système d'Échange d'Informations</div>

            <div class="ticker" id="ticker">
                <div class="tk on"><i class="fas fa-lock"></i><span>Chiffrement de bout en bout</span></div>
                <div class="tk"><i class="fas fa-user-shield"></i><span>Accès réservé aux agents habilités</span></div>
                <div class="tk"><i class="fas fa-clipboard-list"></i><span>Toutes les actions sont journalisées</span></div>
                <div class="tk"><i class="fas fa-signature"></i><span>Échanges signés et vérifiés</span></div>
            </div>
            <div class="tk-dots" id="tkDots"></div>

            <div class="chips">
                <span>Ed25519</span>
                <span>XChaCha20-Poly1305</span>
                <span>Argon2id</span>
                <span>TLS 1.3</span>
            </div>
        </section>

        {{-- ===== Droite : connexion ===== --}}
        <section class="form-panel" id="formPanel">
            <div class="corner corner-tr"></div>
            <div class="corner corner-br"></div>

            <div class="form-head">
                <h2>Connexion</h2>
                <p>Identifiez-vous pour accéder au système.</p>
            </div>

            <div class="status"><i class="fas fa-circle"></i> ACCÈS SÉCURISÉ — AUTHENTIFICATION REQUISE</div>

            @if ($errors->any())
                <div class="alert-custom" role="alert">
                    <i class="fas fa-exclamation-triangle"></i>
                    <span>Identifiants invalides — Vérifiez votre email et mot de passe</span>
                </div>
            @endif
            <div id="errorMessage" class="alert-custom" style="display: none;" role="alert">
                <i class="fas fa-exclamation-triangle"></i>
                <span id="errorText"></span>
            </div>

            <form id="loginForm" method="POST" action="{{ route('login') }}">
                @csrf

                <div class="field f1">
                    <i class="fas fa-envelope ic"></i>
                    <input type="email" id="email" name="email" placeholder=" " value="{{ old('email') }}"
                        autocomplete="username" required autofocus>
                    <label for="email">Email professionnel</label>
                    <span class="bar"></span>
                </div>

                <div class="field f2">
                    <i class="fas fa-lock ic" id="icPass"></i>
                    <input type="password" id="password" name="password" placeholder=" "
                        autocomplete="current-password" required>
                    <label for="password">Mot de passe</label>
                    <button type="button" class="toggle-pass" id="togglePass"
                        aria-label="Afficher le mot de passe" title="Afficher / masquer">
                        <i class="fas fa-eye"></i>
                    </button>
                    <span class="bar"></span>
                    <span class="caps" id="caps"><i class="fas fa-triangle-exclamation"></i> Verrouillage majuscules activé</span>
                </div>

                <div class="form-options">
                    <label class="checkbox-custom">
                        <input type="checkbox" name="remember" id="remember">
                        <span>SE SOUVENIR DE MOI</span>
                    </label>
                    <a href="#" class="forgot-link" onclick="showForgotPassword(event)">MOT DE PASSE OUBLIÉ ?</a>
                </div>

                <button type="submit" class="btn btn-login w-100" id="btnLogin">
                    <span class="lbl"><i class="fas fa-right-to-bracket"></i> ACCÉDER AU SYSTÈME</span>
                </button>
            </form>

            <div class="footer">
                <i class="fas fa-shield-alt"></i> PORTAIL D'ACCÈS SÉCURISÉ — SEI<br>
                <a href="#">Mentions légales</a> • <a href="#">Aide</a> • <a href="#">Contact</a>
                <div class="ver">SEI v1.0.0 — Connexion chiffrée TLS 1.3</div>
            </div>
        </section>
    </main>

    <script>
        const calme = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const loader = document.getElementById('loader');
        const carte = document.getElementById('card');

        /* ---------- États de la carte (vert à l'envoi, rouge en cas d'erreur) ---------- */
        function etat(classe, duree) {
            carte.classList.add(classe);
            if (duree) setTimeout(() => carte.classList.remove(classe), duree);
        }

        // Le panneau de connexion tremble en cas d'erreur
        function secouer() {
            const p = document.getElementById('formPanel');
            p.classList.remove('shake');
            void p.offsetWidth; // relance l'animation
            p.classList.add('shake');
            etat('err', 1400);
        }

        /* ---------- Formulaire ---------- */
        document.getElementById('loginForm').addEventListener('submit', function(e) {
            const email = this.querySelector('input[name="email"]').value;
            const password = this.querySelector('input[name="password"]').value;
            if (!email || !password) {
                e.preventDefault();
                showError('Veuillez remplir tous les champs');
                return;
            }

            // La carte passe au vert et s'accélère, puis l'écran d'authentification apparaît
            carte.classList.add('ok');
            setTimeout(function() {
                loader.style.display = 'flex';
                const etapes = ['Vérification des identifiants', "Contrôle de l'habilitation", 'Ouverture de la session sécurisée'];
                const zone = document.getElementById('ldStep');
                let i = 0;
                setInterval(function() {
                    i = (i + 1) % etapes.length;
                    zone.textContent = etapes[i];
                }, 1000);
            }, 650);
        });

        // Retour arrière du navigateur : on ne laisse pas l'écran de chargement affiché
        window.addEventListener('pageshow', function() {
            loader.style.display = 'none';
            carte.classList.remove('ok');
        });

        function showError(message) {
            const box = document.getElementById('errorMessage');
            document.getElementById('errorText').innerText = message;
            box.style.display = 'flex';
            box.style.opacity = '1';
            secouer();
            setTimeout(() => {
                box.style.opacity = '0';
                setTimeout(() => { box.style.display = 'none'; }, 500);
            }, 5000);
        }

        function showForgotPassword(event) {
            event.preventDefault();
            showError('Contactez votre administrateur système pour réinitialiser votre mot de passe');
        }

        // Afficher / masquer le mot de passe (le cadenas s'ouvre)
        (function() {
            const champ = document.getElementById('password');
            const bouton = document.getElementById('togglePass');
            const cadenas = document.getElementById('icPass');
            bouton.addEventListener('click', function() {
                const visible = champ.type === 'text';
                champ.type = visible ? 'password' : 'text';
                bouton.querySelector('i').className = visible ? 'fas fa-eye' : 'fas fa-eye-slash';
                cadenas.className = visible ? 'fas fa-lock ic' : 'fas fa-lock-open ic';
                bouton.setAttribute('aria-label', visible ? 'Afficher le mot de passe' : 'Masquer le mot de passe');
            });

            // Avertissement « majuscules activées »
            const caps = document.getElementById('caps');
            const verifier = function(e) {
                if (e.getModifierState) caps.classList.toggle('on', e.getModifierState('CapsLock'));
            };
            champ.addEventListener('keydown', verifier);
            champ.addEventListener('keyup', verifier);
            champ.addEventListener('blur', function() { caps.classList.remove('on'); });
        })();

        /* ---------- Bouton : onde au clic et effet magnétique ---------- */
        (function() {
            const b = document.getElementById('btnLogin');
            if (calme) return;

            b.addEventListener('click', function(e) {
                const r = b.getBoundingClientRect();
                const d = Math.max(r.width, r.height);
                const s = document.createElement('span');
                s.className = 'ripple-dot';
                s.style.width = s.style.height = d + 'px';
                s.style.left = (e.clientX - r.left - d / 2) + 'px';
                s.style.top = (e.clientY - r.top - d / 2) + 'px';
                b.appendChild(s);
                setTimeout(() => s.remove(), 650);
            });

            // Le bouton suit légèrement le curseur
            b.addEventListener('mousemove', function(e) {
                const r = b.getBoundingClientRect();
                const x = ((e.clientX - r.left - r.width / 2) / r.width) * 12;
                const y = ((e.clientY - r.top - r.height / 2) / r.height) * 8;
                b.style.transform = 'translate(' + x + 'px,' + (y - 2) + 'px)';
            });
            b.addEventListener('mouseleave', function() { b.style.transform = ''; });
        })();

        /* ---------- Horloge, titre décodé, texte tapé, messages qui défilent ---------- */
        (function() {
            const horloge = document.getElementById('clock');
            const maj = () => { horloge.textContent = new Date().toLocaleTimeString('fr-FR'); };
            maj();
            setInterval(maj, 1000);

            // Le titre se « décode » comme un code qui se résout, au chargement et au survol
            const titre = document.getElementById('titre');
            const final = titre.textContent.trim();
            let enCours = false;
            function decoder() {
                if (enCours || calme) return;
                enCours = true;
                const car = '01#@%&$<>/ABCDEF';
                const total = 24;
                let f = 0;
                const t = setInterval(function() {
                    f++;
                    titre.textContent = Array.from(final).map(function(c, i) {
                        return f > (i + 1) * (total / final.length) ? c : car[Math.floor(Math.random() * car.length)];
                    }).join('');
                    if (f >= total) {
                        clearInterval(t);
                        titre.textContent = final;
                        enCours = false;
                    }
                }, 45);
            }
            setTimeout(decoder, 700);
            titre.addEventListener('mouseenter', decoder);

            // Le sous-titre est écrit lettre par lettre
            const sub = document.getElementById('sub');
            const complet = sub.textContent.trim();
            if (!calme) {
                sub.textContent = '';
                sub.classList.add('typing');
                let i = 0;
                setTimeout(function taper() {
                    sub.textContent = complet.slice(0, ++i);
                    if (i < complet.length) setTimeout(taper, 45);
                    else setTimeout(() => sub.classList.remove('typing'), 2500);
                }, 1100);
            }

            // Un message de confiance à la fois
            const tks = Array.from(document.querySelectorAll('#ticker .tk'));
            const points = document.getElementById('tkDots');
            tks.forEach((_, i) => {
                const p = document.createElement('span');
                if (i === 0) p.className = 'on';
                points.appendChild(p);
            });
            let k = 0;
            setInterval(function() {
                tks[k].classList.remove('on');
                points.children[k].classList.remove('on');
                k = (k + 1) % tks.length;
                tks[k].classList.add('on');
                points.children[k].classList.add('on');
            }, 3200);
        })();

        /* ---------- Inclinaison 3D, reflet, parallaxe du logo, lueur du curseur ---------- */
        (function() {
            if (calme || !window.matchMedia('(hover: hover)').matches) return;
            const scene = document.getElementById('stage');
            const lueur = document.getElementById('cursorGlow');
            let cx = window.innerWidth / 2, cy = window.innerHeight / 2, tx = cx, ty = cy;

            // La lueur suit le curseur avec un léger retard (effet de traînée)
            (function suivre() {
                cx += (tx - cx) * 0.12;
                cy += (ty - cy) * 0.12;
                lueur.style.transform = 'translate(' + cx + 'px,' + cy + 'px)';
                requestAnimationFrame(suivre);
            })();

            window.addEventListener('mousemove', function(e) {
                tx = e.clientX;
                ty = e.clientY;
                lueur.style.opacity = '1';
            });
            document.addEventListener('mouseleave', function() { lueur.style.opacity = '0'; });

            carte.addEventListener('mousemove', function(e) {
                const r = carte.getBoundingClientRect();
                const px = (e.clientX - r.left) / r.width;
                const py = (e.clientY - r.top) / r.height;
                carte.style.setProperty('--ry', ((px - 0.5) * 6) + 'deg');
                carte.style.setProperty('--rx', ((0.5 - py) * 4) + 'deg');
                carte.style.setProperty('--gx', (px * 100) + '%');
                carte.style.setProperty('--gy', (py * 100) + '%');
                scene.style.transform = 'translate(' + ((px - 0.5) * -18) + 'px,' + ((py - 0.5) * -18) + 'px)';
            });

            carte.addEventListener('mouseleave', function() {
                carte.style.setProperty('--ry', '0deg');
                carte.style.setProperty('--rx', '0deg');
                scene.style.transform = '';
            });
        })();

        /* ---------- Réseau de points animé en arrière-plan ---------- */
        (function() {
            const cv = document.getElementById('net');
            if (!cv || !cv.getContext) return;
            const ctx = cv.getContext('2d');
            const souris = { x: -1000, y: -1000 };
            let w, h, noeuds = [], raf = null;

            function dimensionner() {
                const dpr = Math.min(window.devicePixelRatio || 1, 2);
                w = window.innerWidth;
                h = window.innerHeight;
                cv.width = w * dpr;
                cv.height = h * dpr;
                cv.style.width = w + 'px';
                cv.style.height = h + 'px';
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                const n = Math.round(Math.min(90, Math.max(28, (w * h) / 16000)));
                noeuds = Array.from({ length: n }, () => ({
                    x: Math.random() * w,
                    y: Math.random() * h,
                    vx: (Math.random() - 0.5) * 0.35,
                    vy: (Math.random() - 0.5) * 0.35,
                    r: 1 + Math.random() * 1.6,
                }));
            }

            function dessiner(bouger) {
                ctx.clearRect(0, 0, w, h);
                for (const n of noeuds) {
                    if (bouger) {
                        n.x += n.vx;
                        n.y += n.vy;
                        if (n.x < 0 || n.x > w) n.vx *= -1;
                        if (n.y < 0 || n.y > h) n.vy *= -1;
                        // Les points sont légèrement attirés par la souris
                        const dx = souris.x - n.x, dy = souris.y - n.y;
                        const d = Math.hypot(dx, dy);
                        if (d < 160 && d > 1) {
                            n.x += (dx / d) * 0.35;
                            n.y += (dy / d) * 0.35;
                        }
                    }
                    ctx.beginPath();
                    ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
                    ctx.fillStyle = 'rgba(0,212,255,.65)';
                    ctx.fill();
                }
                for (let i = 0; i < noeuds.length; i++) {
                    for (let j = i + 1; j < noeuds.length; j++) {
                        const a = noeuds[i], b = noeuds[j];
                        const d = Math.hypot(a.x - b.x, a.y - b.y);
                        if (d < 130) {
                            ctx.strokeStyle = 'rgba(0,212,255,' + ((1 - d / 130) * 0.32) + ')';
                            ctx.lineWidth = 1;
                            ctx.beginPath();
                            ctx.moveTo(a.x, a.y);
                            ctx.lineTo(b.x, b.y);
                            ctx.stroke();
                        }
                    }
                    const dm = Math.hypot(noeuds[i].x - souris.x, noeuds[i].y - souris.y);
                    if (dm < 180) {
                        ctx.strokeStyle = 'rgba(120,230,255,' + ((1 - dm / 180) * 0.55) + ')';
                        ctx.beginPath();
                        ctx.moveTo(noeuds[i].x, noeuds[i].y);
                        ctx.lineTo(souris.x, souris.y);
                        ctx.stroke();
                    }
                }
            }

            function boucle() {
                dessiner(true);
                raf = requestAnimationFrame(boucle);
            }

            dimensionner();
            if (calme) { dessiner(false); return; }

            window.addEventListener('resize', dimensionner);
            window.addEventListener('mousemove', function(e) { souris.x = e.clientX; souris.y = e.clientY; });
            window.addEventListener('mouseout', function() { souris.x = souris.y = -1000; });

            // On arrête l'animation quand l'onglet n'est pas visible (économie de batterie)
            document.addEventListener('visibilitychange', function() {
                if (document.hidden) { cancelAnimationFrame(raf); raf = null; }
                else if (!raf) boucle();
            });
            boucle();
        })();

        // Erreur renvoyée par le serveur : on secoue aussi le panneau
        if (!calme && document.querySelector('.alert-custom:not(#errorMessage)')) setTimeout(secouer, 700);
    </script>

    @if (session('status'))
        <script>
            showError(@json(session('status')));
        </script>
    @endif

</body>

</html>