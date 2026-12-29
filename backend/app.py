import json
import traceback
from functools import lru_cache
from threading import Lock
from typing import Literal
from urllib.parse import urlsplit

from fastapi import FastAPI, Query, Depends, Request, HTTPException
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.gzip import GZipMiddleware

from .simulation import ROOT, simulate
from .viewer import package, launch

app = FastAPI(title="RASTA")
app.add_middleware(GZipMiddleware, minimum_size=1000, compresslevel=3)
lock = Lock()


def settings(profile: Literal['office','school','market','weekend']='office',
             intensity: int = Query(100,ge=50,le=150), seed: int = Query(27,ge=0,le=999999),
             outage: bool=False, ways: int=Query(4,ge=4,le=8), lanes: int=Query(2,ge=1,le=4),
             mix: Literal['balanced','two_wheeler','freight']='balanced',
             emergency: bool=False, corridor: bool=False):
    return profile,intensity,seed,outage,ways,lanes,mix,emergency,corridor


@lru_cache(maxsize=12)
def compute(*options):
    return json.dumps(list(simulate(*options)),separators=(',',':'))


@app.get('/api/run')
def run(options=Depends(settings)):
    """Every second, in [adaptive, fixed] order."""
    with lock:
        try:
            return Response(compute(*options),media_type='application/json')
        except Exception as exc:
            traceback.print_exc()
            raise HTTPException(500, f'{type(exc).__name__}: {exc}') from exc


def replay(options, mode):
    profile,intensity,seed,_,ways,lanes,mix,emergency,corridor = options
    with lock:
        data = json.loads(compute(*options))
    return package(data,profile,intensity,seed,ways,lanes,mode,mix=mix,emergency=emergency,corridor=corridor)


@app.get('/api/sumo.zip')
def download(options=Depends(settings),mode:int=Query(0,ge=0,le=1)):
    return Response(replay(options,mode),media_type='application/zip',
                    headers={'Content-Disposition':'attachment; filename="TVA-SUMO.zip"'})


@app.post('/api/view')
def open_viewer(request:Request, options=Depends(settings), mode:int=Query(0,ge=0,le=1)):
    # Only a deliberate same-origin action on the local app can open a GUI.
    origin = urlsplit(request.headers.get('origin',''))
    if (origin.hostname not in ('127.0.0.1','localhost','::1') or
        origin.netloc != request.headers.get('host') or
        request.headers.get('x-tva-view')!='open'):
        raise HTTPException(403,'Open the dashboard on localhost to launch the GUI.')
    try:
        launch(replay(options,mode))
    except (RuntimeError,OSError) as exc:
        raise HTTPException(409,str(exc)) from exc
    return {'opened':True}


dist = ROOT/'frontend'/'dist'
if dist.exists():
    app.mount('/',StaticFiles(directory=dist, html=True),name='client')
