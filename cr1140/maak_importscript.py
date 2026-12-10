# maak_importscript.py — schrijft importeer_in_codesys.py opnieuw uit de .st-bestanden. Gebruik: cd cr1140 && python3 maak_importscript.py
import io,re
fb=io.open('FB_SimRijden.st',encoding='utf-8').read()
m=re.search(r'\(\* -+ \*\)\n\(\* Implementatie[^\n]*\n\(\* -+ \*\)\n\n',fb)
fb_decl=fb[:m.start()].rstrip()+'\n'; fb_impl=fb[m.end():]
gvl=io.open('GVL_Toetsen.st',encoding='utf-8').read()
prg=io.open('PLC_PRG.st',encoding='utf-8').read()
k=prg.index('END_VAR')+len('END_VAR\n')
prg_decl=prg[:k]; prg_impl=prg[k:].lstrip('\n')
def q(s): assert '"""' not in s; return 'u"""'+s+'"""'
out=u'''# -*- coding: utf-8 -*-
# importeer_in_codesys.py — maakt GVL_Toetsen, FB_SimRijden en PLC_PRG aan in het geopende CODESYS-project.
# Gebruik: project voor de CR1140 openen (bibliotheek ifmRawCAN toegevoegd), dan
#          Extra (Tools) → Scripting → Execute Script File… → dit bestand.
# Bestaat een object al, dan wordt de tekst vervangen (bv. PLC_PRG uit het sjabloon).
# Gegenereerd uit de .st-bestanden in cr1140/ van de repo sensorlab; pas die aan, niet dit script.
from __future__ import print_function

FB_DECL = %s
FB_IMPL = %s
GVL_DECL = %s
PRG_DECL = %s
PRG_IMPL = %s

proj = projects.primary
if proj is None:
    raise Exception("Geen project geopend")
apps = proj.find("Application", True)
if not apps:
    raise Exception("Geen object 'Application' gevonden in het project")
app = apps[0]

def zoek(naam):
    gevonden = app.find(naam, True)
    return gevonden[0] if gevonden else None

def pou(naam, soort, decl, impl):
    obj = zoek(naam)
    if obj is None:
        obj = app.create_pou(name=naam, type=soort)
        print("aangemaakt: " + naam)
    else:
        print("bijgewerkt: " + naam)
    obj.textual_declaration.replace(decl)
    obj.textual_implementation.replace(impl)

obj = zoek("GVL_Toetsen")
if obj is None:
    obj = app.create_gvl("GVL_Toetsen")
    print("aangemaakt: GVL_Toetsen")
else:
    print("bijgewerkt: GVL_Toetsen")
obj.textual_declaration.replace(GVL_DECL)

pou("FB_SimRijden", PouType.FunctionBlock, FB_DECL, FB_IMPL)
pou("PLC_PRG", PouType.Program, PRG_DECL, PRG_IMPL)
print("Klaar. Controleer: PLC_PRG in een cyclische taak (10-20 ms), daarna Build (F11).")
'''%(q(fb_decl),q(fb_impl),q(gvl),q(prg_decl),q(prg_impl))
io.open('importeer_in_codesys.py','w',encoding='utf-8',newline='\r\n').write(out)
print(len(out))
