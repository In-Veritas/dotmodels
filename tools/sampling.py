"""Approximately uniform surface sampling, with indexed closed triangles.

No anatomical region gets a separate density multiplier. Longitudinal stations
and transverse samples both follow physical arc length, then a local tangent
relaxation removes ring-count transitions. Eye/fin-tip landmarks are pinned
vertices, not additional crowded rings.
"""
from bisect import bisect_left
import math

from anatomy import cross, sub


def dot(a,b):
    return sum(x*y for x,y in zip(a,b))


def interpolate_arc(distances,parameters,d):
    i = max(1,min(len(distances)-1,bisect_left(distances,d)))
    t = (d-distances[i-1])/max(1e-14,distances[i]-distances[i-1])
    return parameters[i-1]+t*(parameters[i]-parameters[i-1])


def sample_surface(fn,step,anchors=(),contours=(0.,.5)):
    n = 384
    probe_us = [.5-.5*math.cos(math.pi*i/n) for i in range(n+1)]
    meridians = 12
    previous = [fn(0,j/meridians) for j in range(meridians)]
    distance = [0.]
    for u in probe_us[1:]:
        samples = [fn(u,j/meridians) for j in range(meridians)]
        distance.append(distance[-1]+sum(math.dist(a,b) for a,b in zip(samples,previous))/meridians)
        previous = samples
    count = max(4,round(distance[-1]/(step*math.sqrt(3)/2)))
    stations = [interpolate_arc(distance,probe_us,distance[-1]*i/count) for i in range(count+1)]
    points=[];uvs=[];rings=[];faces=[];locked={};limits=[]
    for row,u in enumerate(stations):
        vs=[j/128 for j in range(129)]
        samples=[fn(u,v) for v in vs]
        arcs=[0.]
        for a,b in zip(samples,samples[1:]):arcs.append(arcs[-1]+math.dist(a,b))
        if arcs[-1]<1e-7:
            rings.append([len(points)]);points.append(samples[0]);uvs.append((u,0.));limits.append((u,u));continue
        ring=[]
        parameters=[]
        # Distribute between contour meridians instead of snapping a sample
        # onto a border and leaving its former neighbor almost coincident.
        boundaries=sorted(contours)+[1.]
        for lo,hi in zip(boundaries,boundaries[1:]):
            start,end=arcs[round(lo*128)],arcs[round(hi*128)]
            # With fixed silhouette meridians, rounding up a short quadrant
            # can halve its spacing. Prefer the lower count on the body;
            # longitudinal rows still supply neighbors at the target distance.
            divisions=(end-start)/step
            segments=max(1,math.floor(divisions) if len(contours)==4 else round(divisions))
            for j in range(segments):
                phase=.30*(-1 if row%2 else 1)*math.sin(math.pi*j/segments)
                v=interpolate_arc(arcs,vs,start+(end-start)*(j+phase)/segments)
                parameters.append(lo if j==0 else v)
        # A thin foil still needs one vertex on each face at the coarsest tip.
        if len(parameters)<4:parameters=[0.,.25,.5,.75]
        for v in parameters:
            if v in contours:locked[len(points)]=v
            ring.append(len(points));points.append(fn(u,v));uvs.append((u,v))
            limits.append(((u+stations[max(0,row-1)])*.5,(u+stations[min(count,row+1)])*.5))
        rings.append(ring)
    for a,b in zip(rings,rings[1:]):
        if len(a)==1:
            faces.extend((a[0],b[(j+1)%len(b)],b[j]) for j in range(len(b)));continue
        if len(b)==1:
            faces.extend((a[j],a[(j+1)%len(a)],b[0]) for j in range(len(a)));continue
        j=k=0
        while j<len(a) or k<len(b):
            av=uvs[a[(j+1)%len(a)]][1]+(1 if j+1>=len(a) else 0)
            bv=uvs[b[(k+1)%len(b)]][1]+(1 if k+1>=len(b) else 0)
            if j<len(a) and (k==len(b) or av<=bv):
                faces.append((a[j%len(a)],a[(j+1)%len(a)],b[k%len(b)]));j+=1
            else:
                faces.append((a[j%len(a)],b[(k+1)%len(b)],b[k%len(b)]));k+=1
    fixed=set(rings[0]+rings[-1])
    for u,v in anchors:
        p=fn(u,v)
        i=min((i for i in range(len(points)) if i not in fixed),key=lambda i:math.dist(points[i],p))
        points[i]=p;uvs[i]=(u,v);fixed.add(i)
    # An edge flips only when it shortens the triangulation without folding
    # either new triangle. This removes the zipper's systematic diagonal bias.
    def flip_edges():
        adjacency={}
        for fi,tri in enumerate(faces):
            for a,b,c in ((tri[0],tri[1],tri[2]),(tri[1],tri[2],tri[0]),(tri[2],tri[0],tri[1])):
                adjacency.setdefault(tuple(sorted((a,b))),[]).append((fi,a,b,c))
        touched=set();live_edges=set(adjacency)
        for edge,pair in adjacency.items():
            if len(pair)!=2:continue
            fi,a,b,c=pair[0];fj,bb,aa,d=pair[1]
            if fi in touched or fj in touched or a!=aa or b!=bb or c==d:continue
            new_edge=tuple(sorted((c,d)))
            if new_edge in live_edges:continue
            if math.dist(points[c],points[d])>=.94*math.dist(points[a],points[b]):continue
            oldn=cross(sub(points[b],points[a]),sub(points[c],points[a]))
            n1=cross(sub(points[d],points[c]),sub(points[b],points[c]))
            n2=cross(sub(points[c],points[d]),sub(points[a],points[d]))
            if dot(oldn,n1)<=0 or dot(oldn,n2)<=0:continue
            # Do not flip across the front/back of a very thin foil.
            othern=cross(sub(points[a],points[b]),sub(points[d],points[b]))
            if dot(oldn,othern)<.4*math.hypot(*oldn)*math.hypot(*othern):continue
            faces[fi]=(c,d,b);faces[fj]=(d,c,a);touched.update((fi,fj))
            live_edges.remove(edge);live_edges.add(new_edge)

    for iteration in range(10):
        if iteration in (0,4,8):flip_edges()
        neighbors=[set() for _ in points]
        for a,b,c in faces:
            neighbors[a].update((b,c));neighbors[b].update((a,c));neighbors[c].update((a,b))
        updates=[]
        for i,(u,v) in enumerate(uvs):
            if i in fixed:updates.append((u,v));continue
            p=points[i];force=[0.,0.,0.]
            # Spring spacing on the surface, rather than equal parameter
            # increments. Long and short edges exert opposite forces.
            for j in neighbors[i]:
                delta=sub(points[j],p);length=math.hypot(*delta)
                if length<1e-9:continue
                weight=max(-1.,min(1.,(length-step)/length))
                for k in range(3):force[k]+=delta[k]*weight
            force=[f*.40/max(1,len(neighbors[i])) for f in force]
            eps=1e-5
            du=tuple(x/(2*eps) for x in sub(fn(min(1,u+eps),v),fn(max(0,u-eps),v)))
            dv=tuple(x/(2*eps) for x in sub(fn(u,(v+eps)%1),fn(u,(v-eps)%1)))
            aa,bb,ab=dot(du,du),dot(dv,dv),dot(du,dv)
            det=aa*bb-ab*ab
            if det<1e-14:updates.append((u,v));continue
            au,av=dot(force,du),dot(force,dv)
            su,sv=(au*bb-av*ab)/det,(av*aa-au*ab)/det
            if i in locked:su,sv=au/aa,0.
            motion=math.hypot(*(su*x+sv*y for x,y in zip(du,dv)))
            scale=min(1,step*.12/max(1e-12,motion))
            lower,upper=limits[i]
            updates.append((max(lower,min(upper,u+su*scale)),(v+sv*scale)%1))
        uvs=updates;points=[fn(u,v) for u,v in uvs]
    for ring,reverse in ((rings[0],True),(rings[-1],False)):
        if len(ring)>1:
            center=tuple(sum(points[j][k] for j in ring)/len(ring) for k in range(3))
            idx=len(points);points.append(center);uvs.append((0 if reverse else 1,0))
            for j in range(len(ring)):
                tri=(idx,ring[j],ring[(j+1)%len(ring)])
                faces.append(tuple(reversed(tri)) if reverse else tri)
    return points,faces,uvs,len(stations)-1
