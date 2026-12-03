'use strict';
/* Plattformabhängige Standardpfade (Windows, Linux, macOS). Jeder Wert ist per Umgebungsvariable
   überschreibbar: ORCA_PROFILES, ORCA (Programm), CHROME. */
const fs = require('fs');
const path = require('path');
const os = require('os');

const first = list => list.find(p => p && fs.existsSync(p)) || list[0];
const home = os.homedir();
// Nur Profilordner mit lesbaren JSON-Profilen (Prüfung am Anycubic-Ordner) (Orca ≥ 2.5 liefert Profile als binäre .opc-Archive, die die Werkzeuge nicht lesen)
const hasJsonProfiles = d => { try { return fs.existsSync(path.join(d, 'Anycubic', 'filament')); } catch (e) { return false; } };

function orcaProfiles() {
  if (process.env.ORCA_PROFILES) return process.env.ORCA_PROFILES;
  if (process.platform === 'win32') return 'C:/Program Files/OrcaSlicer/resources/profiles';
  if (process.platform === 'darwin') return '/Applications/OrcaSlicer.app/Contents/Resources/profiles';
  const list = [
    '/opt/orcaslicer/resources/profiles', '/usr/share/OrcaSlicer/resources/profiles',
    '/var/lib/flatpak/app/com.orcaslicer.OrcaSlicer/current/active/files/share/OrcaSlicer/profiles',
    path.join(home, '.local/share/flatpak/app/com.orcaslicer.OrcaSlicer/current/active/files/share/OrcaSlicer/profiles'),
  ];
  return list.find(hasJsonProfiles) || list[0];
}

function orcaExe() {
  if (process.env.ORCA) return process.env.ORCA;
  if (process.platform === 'win32') return 'C:\\Program Files\\OrcaSlicer\\orca-slicer.exe';
  if (process.platform === 'darwin') return '/Applications/OrcaSlicer.app/Contents/MacOS/OrcaSlicer';
  return first(['/usr/bin/orca-slicer', '/opt/orcaslicer/bin/orca-slicer', path.join(home, 'Applications/OrcaSlicer.AppImage')]);
}

function chrome() {
  if (process.env.CHROME) return process.env.CHROME;
  if (process.platform === 'win32') return path.join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe');
  if (process.platform === 'darwin') return '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  return first(['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium']);
}

const FLATPAK_ID = 'com.orcaslicer.OrcaSlicer';

/* Befehl zum Starten von OrcaSlicer als Liste [Programm, ...feste Argumente].
   ORCA="flatpak run com.orcaslicer.OrcaSlicer" (mit Leerzeichen getrennt) wird zerlegt; ohne ORCA und ohne
   installiertes Programm unter Linux wird das Flatpak genutzt, falls vorhanden. Im Flatpak-Sandkasten ist nur
   /tmp freigegeben (--filesystem=/tmp); Testdateien müssen dort liegen (os.tmpdir() tut das). */
function orcaCommand() {
  if (process.env.ORCA) return process.env.ORCA.trim().split(/\s+/);
  const exe = orcaExe();
  if (process.platform === 'linux' && !fs.existsSync(exe)) {
    try {
      require('child_process').execFileSync('flatpak', ['info', FLATPAK_ID], { stdio: 'ignore' });
      return ['flatpak', 'run', '--filesystem=/tmp', FLATPAK_ID];
    } catch (e) { /* kein Flatpak */ }
  }
  return [exe];
}

// Orca mit Argumenten ausführen (wie execFileSync); die Argumente von ORCA kommen davor
function runOrca(args, opts) {
  const [cmd, ...pre] = orcaCommand();
  return require('child_process').execFileSync(cmd, [...pre, ...args], opts);
}

module.exports = { orcaProfiles, orcaExe, orcaCommand, runOrca, chrome };
