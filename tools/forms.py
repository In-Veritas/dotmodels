"""Revision 6: independent blue-whale anatomy and humpback pectoral paddles.

Authored from the reference photographs, not derived from a downloaded mesh.
Coordinates use X along the animal, Y dorsal, Z lateral. All functions describe
closed surfaces; the sampler decides their vertex spacing independently.
"""
import math

from anatomy import Profile, cross, unit, mix, smooth, foil_section

TAU = math.tau


def bezier(points, u):
    a, b, c, d = points
    q = 1-u
    center = tuple(q**3*a[k]+3*q*q*u*b[k]+3*q*u*u*c[k]+u**3*d[k] for k in range(3))
    tangent = unit(tuple(3*q*q*(b[k]-a[k])+6*q*u*(c[k]-b[k])+3*u*u*(d[k]-c[k]) for k in range(3)))
    return center, tangent


def foil(ca, sa):
    t = (1-ca)*.5
    value = (.2969*math.sqrt(t)-.126*t-.3516*t*t+.2843*t**3-.1036*t**4)/.05
    return max(0, value)*(1 if sa >= 0 else -1)


def paddle(points, widths, thickness, side, tubercles=False):
    """A tapered paddle in a moving frame, with a short rounded distal cap."""
    width = Profile(widths)

    def surface(u, v):
        center, tangent = bezier(points, u)
        # Project the longitudinal axis onto the plane normal to the span.
        chord_axis = unit((1-tangent[0]**2, -tangent[0]*tangent[1], -tangent[0]*tangent[2]))
        normal = tuple(side*x for x in cross(tangent, chord_axis))
        twist = math.radians(-5+12*smooth(.12,1,u))
        chord_axis, normal = (
            tuple(a*math.cos(twist)+b*math.sin(twist) for a,b in zip(chord_axis,normal)),
            tuple(b*math.cos(twist)-a*math.sin(twist) for a,b in zip(chord_axis,normal)))
        w = width(u)[0]
        cap_start = .94
        if u > cap_start:
            t = (u-cap_start)/(1-cap_start)
            w = width(cap_start)[0]*math.sqrt(max(0,1-t*t))
        ca, sa = foil_section(v)
        along = -ca*w*.5
        if tubercles:
            # Broad, low fleshy lobes along the leading margin, not teeth.
            lobes = sum((.028+.013*math.sin(j*1.7)**2)*math.exp(-((u-(.12+j*.101))/.036)**2) for j in range(8))
            along -= lobes*((1+ca)*.5)**5*(1-smooth(.85,.96,u))
        thick = thickness*(1-.58*u)*w/width(.18)[0]
        lift = thick*foil(ca,sa)+.025*math.sin(math.pi*u)*(1-ca*ca)
        return tuple(center[k]+chord_axis[k]*along+normal[k]*lift for k in range(3))
    return surface


def humpback_pectoral(side):
    # The photographed flippers are long paddles: a broad proximal third,
    # shallow bow, modest taper, rounded tip. Their pose differs in elevation,
    # rather than using a large aft hook or a strongly twisted scimitar.
    if side > 0:
        control = [(-2.13,-.43,.58),(-2.36,-.72,1.52),(-2.24,-1.48,2.68),(-1.98,-1.43,3.64)]
    else:
        control = [(-2.13,-.43,-.58),(-2.43,-.47,-1.55),(-2.42,-.77,-2.73),(-2.19,-.66,-3.67)]
    widths = [(0,.43),(.12,.66),(.25,.71),(.43,.65),(.63,.51),(.80,.36),(.94,.17),(1,0)]
    return paddle(control,widths,.073,side,True)


class BlueWhale:
    """A new longitudinal loft, with a broad rostrum and a long tapered trunk."""
    def __init__(self):
        # u, breadth radius, back, throat/belly, mouth corner. Each contour is
        # independent; no cylindrical trunk with added shoulder bulges.
        self.profile = Profile([
            (0,0,.25,.25,.25),(.005,.13,.335,.135,.245),
            (.015,.22,.37,.025,.24),(.035,.32,.395,-.08,.235),
            (.07,.43,.42,-.235,.225),(.12,.53,.47,-.35,.205),
            (.18,.59,.545,-.455,.155),(.24,.625,.625,-.56,.055),
            (.31,.655,.70,-.645,-.035),(.38,.65,.715,-.665,-.035),
            (.47,.595,.67,-.595,-.01),(.57,.485,.575,-.465,.015),
            (.67,.35,.45,-.32,.035),(.77,.225,.315,-.215,.035),
            (.86,.13,.215,-.15,.025),(.94,.072,.14,-.105,.018),
            (1,.048,.09,-.072,.009)])
        self.tail = Profile([(0,4.12,4.78,.008),(.10,4.025,4.99,.014),
            (.28,4.065,5.075,.026),(.52,4.27,5.09,.047),
            (.76,4.62,5.115,.072),(.92,4.93,5.17,.09),(1,5.23,5.23,.10)])

    def body(self,u,v):
        theta = TAU*v
        ct, st = math.cos(theta), math.sin(theta)
        w, top, bottom, mouth = self.profile(u)
        if u < .015:
            # Ellipsoidal cap gives the wide U-shaped tip a finite radius.
            rw,rt,rb,rm = self.profile(.015)
            r = math.sqrt(max(0,1-(1-u/.015)**2))
            w,top,bottom,mouth = rw*r,.25+(rt-.25)*r,.25+(rb-.25)*r,.25+(rm-.25)*r
        head = 1-smooth(.16,.35,u)
        seam = mouth*head+(top+bottom)*.5*(1-head)
        # A shallow broad rostrum blends continuously into the trunk. The
        # lower jaw is fuller, then becomes a finer, compressed tail stock.
        y = seam+(top-seam)*max(ct,0)**(1-.23*head)-(seam-bottom)*max(-ct,0)**(1+.08*head)
        z = w*st*(1+.025*head*max(-ct,0))
        signed = math.atan2(st,ct)
        crease = math.exp(-((abs(signed)-math.pi/2)/.065)**2)*head*smooth(0,.012,u)
        lip = math.exp(-((abs(signed)-1.70)/.115)**2)*head*smooth(0,.025,u)
        z += st*(-.016*crease+.018*lip)
        # One low median ridge and the paired blowhole platform.
        ridge = .022*math.exp(-(signed/.20)**2)*smooth(.015,.04,u)*(1-smooth(.17,.24,u))
        platform = .023*math.exp(-((u-.235)/.025)**2-(signed/.28)**2)
        y += ridge+platform
        vent = math.atan2(math.sin(theta-math.pi),math.cos(theta-math.pi))
        envelope = smooth(.04,.10,u)*(1-smooth(.45,.57,u))*(1-smooth(1.0,1.38,abs(vent)))
        groove = .006*envelope*(.5+.5*math.cos(vent*28))**4
        y -= ct*groove
        z -= st*groove
        return (-5+9.38*u,y,z)

    def color(self,u,v,p):
        theta = TAU*v
        mottle = math.sin(u*29+math.sin(theta*3))*math.sin(theta*5-u*11)
        mottle += .25*math.sin(u*79+theta*13)
        color = mix((.29,.47,.55),(.48,.65,.71),.5+.23*mottle)
        color = mix(color,(.64,.78,.80),smooth(.30,.95,-math.cos(theta))*.36)
        signed=math.atan2(math.sin(theta),math.cos(theta))
        jaw=math.exp(-((abs(signed)-math.pi/2)/.065)**2)*(1-smooth(.19,.27,u))
        color=mix(color,(.55,.70,.74),jaw*.48)
        return color

    def pectoral(self,side):
        control = [(-2.25,-.30,side*.49),(-2.06,-.42,side*.90),
                   (-1.69,-.54,side*1.45),(-1.34,-.55,side*1.76)]
        return paddle(control,[(0,.29),(.16,.40),(.37,.39),(.62,.31),(.83,.22),(.94,.12),(1,0)],.043,side)

    def fluke(self,side):
        def surface(u,v):
            lead,trail,y = self.tail(u)
            if u > .92:
                a,b,_ = self.tail(.92)
                half = (b-a)*.5*math.sqrt(max(0,1-((u-.92)/.08)**2))
                middle = (lead+trail)*.5
                lead,trail = middle-half,middle+half
            ca,sa = foil_section(v)
            thick = .065*(1-u)**.65
            y += thick*foil(ca,sa)+.018*math.sin(math.pi*u)*(1-ca*ca)
            return (lead+(trail-lead)*(1-ca)*.5,y,side*1.36*u)
        return surface

    def dorsal(self,u,v):
        # A small recurved fin, independent of body sampling. The root lies
        # below the skin. Closed terminal section avoids a dense dorsal stripe.
        ca,sa = foil_section(v)
        cx = 2.57+.20*u-.05*u*u
        chord = .48*(1-u)**.82
        y = .205+.335*u
        return (cx-ca*chord*.5,y,.055*(1-u)*sa)
