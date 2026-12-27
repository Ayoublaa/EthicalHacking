# ORBIS AI - Etape 2 : preuve d'inference locale
# Interroge UNIQUEMENT http://127.0.0.1:11434 (Ollama sur ce poste).
# Aucune reponse n'est predefinie : si Ollama echoue, l'erreur reelle est affichee.

$ErrorActionPreference = 'Stop'
$api = 'http://127.0.0.1:11434'
$modeles = @('qwen3.5:4b-q4_K_M', 'qwen2.5:7b')
$question = [regex]::Unescape("En une seule phrase, explique ce qu'est un port r\u00e9seau ouvert.")

function Appeler([string]$chemin, $corps) {
    if ($null -eq $corps) { return Invoke-RestMethod "$api$chemin" -TimeoutSec 15 }
    $octets = [Text.Encoding]::UTF8.GetBytes(($corps | ConvertTo-Json -Depth 6))
    Invoke-RestMethod "$api$chemin" -Method Post -Body $octets -ContentType 'application/json; charset=utf-8' -TimeoutSec 900
}

try { $version = (Appeler '/api/version' $null).version }
catch { Write-Host "ECHEC : Ollama ne repond pas. $($_.Exception.Message)" -ForegroundColor Red; exit 1 }

try {
    $internet = [bool](@(Get-NetConnectionProfile -ErrorAction Stop | Where-Object { "$($_.IPv4Connectivity)" -eq 'Internet' -or "$($_.IPv6Connectivity)" -eq 'Internet' }).Count)
} catch { $internet = $null }

$installes = @((Appeler '/api/tags' $null).models)
$debut = Get-Date
Write-Host "ORBIS AI - TEST D'INFERENCE LOCALE"
Write-Host "Date : $($debut.ToString('yyyy-MM-dd HH:mm:ss K'))"
Write-Host "Ollama : $version"
Write-Host "Windows connecte a Internet : $internet"

$resultats = @()
foreach ($m in $modeles) {
    Write-Host ''
    Write-Host "=== $m ==="
    $fiche = $installes | Where-Object { $_.name -eq $m } | Select-Object -First 1
    if (-not $fiche) {
        Write-Host 'ECHEC : modele non installe' -ForegroundColor Red
        $resultats += [ordered]@{ modele = $m; succes = $false; erreur = 'modele non installe' }
        continue
    }
    try {
        $demande = [ordered]@{
            model = $m; prompt = $question; stream = $false; keep_alive = '5m'
            options = [ordered]@{ temperature = 0; seed = 42; num_ctx = 4096; num_predict = 200 }
        }
        # Seul Qwen3.5 possede un mode de reflexion a desactiver
        if ($m -like 'qwen3.5*') { $demande.think = $false }
        $r = Appeler '/api/generate' $demande
        $memoire = @((Appeler '/api/ps' $null).models) | Where-Object { $_.name -eq $m } | Select-Object -First 1
        $vitesse = $null
        if ($r.eval_duration -gt 0) { $vitesse = [math]::Round($r.eval_count / ($r.eval_duration / 1e9), 2) }
        $vide = [string]::IsNullOrWhiteSpace($r.response)

        Write-Host "Empreinte       : $($fiche.digest)"
        Write-Host "Quantification  : $($fiche.details.quantization_level) | Parametres : $($fiche.details.parameter_size)"
        Write-Host "Reponse         : $($r.response)"
        Write-Host ("Chargement      : {0:N1} s" -f ($r.load_duration / 1e9))
        Write-Host ("Duree totale    : {0:N1} s" -f ($r.total_duration / 1e9))
        Write-Host "Tokens produits : $($r.eval_count) | Vitesse : $vitesse tokens/s"
        if ($memoire) { Write-Host ("Memoire modele  : {0:N1} Go" -f ($memoire.size / 1GB)) }
        Write-Host "Fin             : $($r.done_reason)"
        if ($vide) { Write-Host 'ECHEC : reponse vide' -ForegroundColor Red }

        $resultats += [ordered]@{
            modele = $m; succes = (-not $vide); empreinte = $fiche.digest; taille_octets = $fiche.size
            quantification = $fiche.details.quantization_level; parametres = $fiche.details.parameter_size
            demande = $demande; reponse_brute = $r.response; reflexion = $r.thinking; fin = $r.done_reason
            tokens_prompt = $r.prompt_eval_count; tokens_produits = $r.eval_count; tokens_par_seconde = $vitesse
            chargement_ns = $r.load_duration; generation_ns = $r.eval_duration; total_ns = $r.total_duration
            memoire_octets = $memoire.size; memoire_gpu_octets = $memoire.size_vram
        }
    } catch {
        $e = $_.Exception.Message
        if ($_.ErrorDetails -and $_.ErrorDetails.Message) { $e = "$e | $($_.ErrorDetails.Message)" }
        Write-Host "ECHEC : $e" -ForegroundColor Red
        $resultats += [ordered]@{ modele = $m; succes = $false; erreur = $e }
    } finally {
        # Libere la memoire pour ne jamais garder deux modeles charges
        try { $null = Appeler '/api/generate' @{ model = $m; keep_alive = 0 } } catch { }
    }
}

$nom = 'test_ollama_{0}.json' -f $debut.ToString('yyyyMMdd_HHmmss')
[ordered]@{ date = $debut.ToString('o'); ollama = $version; internet = $internet; question = $question; resultats = $resultats } |
    ConvertTo-Json -Depth 8 | Set-Content (Join-Path $PSScriptRoot $nom) -Encoding UTF8
Write-Host ''
Write-Host "Fichier enregistre : $nom" -ForegroundColor Green
