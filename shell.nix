# From the project root: nix-shell --run tva
{ pkgs ? import <nixpkgs> {} }:
let
  inherit (pkgs) sumo;
  # Windows checkouts may put CRLF inside the scripts evaluated by WSL.
  unixLines = builtins.replaceStrings [ "\r\n" ] [ "\n" ];
  pythonEnv = pkgs.python3.withPackages (p: [ p.fastapi p.uvicorn ]);
  python3 = "${pythonEnv}/bin/python3";
  # The project imports sumo.SUMO_HOME to locate bin/sumo and bin/netconvert.
  # Nix puts executables in bin and the real TraCI modules in share/sumo/tools.
  prefix = pkgs.writeTextDir "sumo.py" (unixLines ''
    SUMO_HOME = "${sumo}"
  '');
  tva = pkgs.writeShellScriptBin "tva" (unixLines ''
    set -eu
    if [ ! -f backend/app.py ] || [ ! -f frontend/dist/index.html ]; then
      echo "Run tva from incursion_tva with the built frontend/dist directory." >&2
      exit 1
    fi
    "${python3}" -c 'import traci, sumolib, sumo, fastapi, uvicorn'
    exec "${python3}" -m uvicorn backend.app:app --host 127.0.0.1 --port 8027
  '');
in
pkgs.mkShell {
  packages = [ pythonEnv sumo tva ];
  shellHook = unixLines ''
    unset PYTHONHOME
    export SUMO_HOME="${sumo}/share/sumo"
    export PYTHONPATH="${prefix}:$SUMO_HOME/tools"
    export PYTHONNOUSERSITE=1
    export PYTHONDONTWRITEBYTECODE=1
  '';
}
