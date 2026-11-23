"""Shared numeric helpers and species metadata; no dense source meshes."""
import math

def clamp(v, a=0., b=1.):
    return max(a, min(b, v))


def smooth(a, b, v):
    t = clamp((v - a) / (b - a))
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return tuple(x + (y - x) * clamp(t) for x, y in zip(a, b))


def sub(a, b):
    return tuple(x - y for x, y in zip(a, b))


def cross(a, b):
    return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])


def unit(v):
    length = math.sqrt(sum(x*x for x in v))
    return tuple(x / length for x in v) if length > 1e-12 else (0., 1., 0.)


def foil_section(v):
    """Uniform chord spacing on each side of a thin hydrofoil."""
    v %= 1
    c = 1-4*v if v < .5 else 4*v-3
    s = math.sqrt(max(0,1-c*c)) * (1 if v < .5 else -1)
    return c,s



class Profile:
    """Monotone cubic interpolation: smooth lofts without spline overshoot."""
    def __init__(self, rows):
        self.rows = rows
        self.slopes = []
        for col in range(1, len(rows[0])):
            h = [b[0]-a[0] for a, b in zip(rows, rows[1:])]
            d = [(b[col]-a[col])/dt for a, b, dt in zip(rows, rows[1:], h)]
            m = [d[0]]
            for i in range(1, len(rows)-1):
                if d[i-1]*d[i] <= 0:
                    m.append(0.)
                else:
                    w1, w2 = 2*h[i]+h[i-1], h[i]+2*h[i-1]
                    m.append((w1+w2)/(w1/d[i-1]+w2/d[i]))
            self.slopes.append(m+[d[-1]])

    def __call__(self, u):
        u = clamp(u)
        i = next((i for i in range(len(self.rows)-1) if u <= self.rows[i+1][0]), len(self.rows)-2)
        a, b = self.rows[i:i+2]
        h = b[0]-a[0]
        t = (u-a[0])/h
        return tuple((2*t**3-3*t*t+1)*a[c]+(t**3-2*t*t+t)*h*m[i]
                     +(-2*t**3+3*t*t)*b[c]+(t**3-t*t)*h*m[i+1]
                     for c, m in enumerate(self.slopes, 1))



SPECIES = {'blue': {'name': 'Baleia-azul', 'scientificName': 'Balaenoptera musculus', 'seed': 11, 'referenceLengthM': 27, 'description': 'Um corpo comprido e afilado, um rostro largo e achatado, pequenas peitorais e uma dorsal muito posterior.', 'features': ['Rostro largo em U e crista mediana', 'Pregas ventrais longitudinais', 'Dorsal pequena e posterior', 'Pigmentação azul-acinzentada mosqueada']}, 'right': {'name': 'Franca-austral', 'scientificName': 'Eubalaena australis', 'seed': 23, 'referenceLengthM': 16, 'description': 'Cabeça volumosa, mandíbula fortemente arqueada e calosidades claras. Dorso contínuo e peitorais largas, como remos.', 'features': ['Mandíbula arqueada', 'Calosidades no rostro, lábios e acima dos olhos', 'Peitorais largas e arredondadas', 'Sem nadadeira dorsal e sem pregas ventrais']}, 'humpback': {'name': 'Jubarte', 'scientificName': 'Megaptera novaeangliae', 'seed': 37, 'referenceLengthM': 15, 'description': 'Peitorais muito longas, tubérculos no rostro e uma corcova antes da dorsal. Garganta pregueada e cauda recortada com manchas próprias.', 'features': ['Peitorais longas com borda tuberculada', 'Tubérculos no rostro e na mandíbula', 'Corcova e dorsal falcada', 'Pregas ventrais e padrão caudal assimétrico']}}
