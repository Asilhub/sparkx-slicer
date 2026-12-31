# STEP -> STL (freecadcmd ichida ishlaydi)
import os, Part, MeshPart
s = Part.Shape()
s.read(os.environ['SL_IN'])
MeshPart.meshFromShape(Shape=s, LinearDeflection=0.05, AngularDeflection=0.2, Relative=False).write(os.environ['SL_OUT'])
