#!/usr/bin/env python3
"""Check the mm layout draft. Run with --svg to regenerate docs/layout.svg."""
import argparse
import json
import math
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'src/data/room.json'
EPS = 0.01


def dot(a, b):
    return a[0]*b[0] + a[1]*b[1]


def frame(w):
    a, b = w['start'], w['end']
    length = math.dist(a, b)
    u = ((b[0]-a[0])/length, (b[1]-a[1])/length)
    return a, u, (-u[1], u[0]), length


def point(a, u, n, s, t):
    return (a[0]+u[0]*s+n[0]*t, a[1]+u[1]*s+n[1]*t)


def strip(w, lo, hi, t0, t1):
    a, u, n, _ = frame(w)
    return [point(a,u,n,s,t) for s,t in [(lo,t0),(hi,t0),(hi,t1),(lo,t1)]]


def footprint(f):
    x,z = f['position']
    w,d = f['size']['w']/2, f['size']['d']/2
    angle = math.radians(f['rotation'])
    c,s = math.cos(angle),math.sin(angle)
    return [(x+c*a-s*b,z+s*a+c*b) for a,b in [(-w,-d),(w,-d),(w,d),(-w,d)]]


def intersects(p, q):
    # Separating axes. Touching edges do not consume clearance.
    for poly in (p,q):
        for i,a in enumerate(poly):
            b = poly[(i+1)%len(poly)]
            axis = (a[1]-b[1],b[0]-a[0])
            length = math.hypot(*axis)
            if length < EPS:
                continue
            axis = (axis[0]/length,axis[1]/length)
            x,y = [dot(v,axis) for v in p],[dot(v,axis) for v in q]
            if min(max(x),max(y))-max(min(x),min(y)) <= EPS:
                return False
    return True


def bounds(poly):
    return min(p[0] for p in poly),min(p[1] for p in poly),max(p[0] for p in poly),max(p[1] for p in poly)


def check(d):
    errors = []
    def fail(message):
        errors.append(message)
    if d.get('units') != 'mm' or d.get('schemaVersion') not in (1,2,3):
        fail('Expected mm and schemaVersion 1/2/3')
    for key in ('rooms','walls','doors','windows','furniture'):
        ids = [o['id'] for o in d[key]]
        if len(set(ids)) != len(ids):
            fail('Duplicate IDs in '+key)
    walls = {w['id']:w for w in d['walls']}
    rooms = {r['id']:r for r in d['rooms']}
    materials = d['materials']
    openings = {}
    for w in walls.values():
        if math.dist(w['start'],w['end']) <= 0:
            fail('Zero length wall '+w['id'])
        if w['material'] not in materials:
            fail('Unknown wall material '+w['id'])
        if w['kind']=='railing' and not (0 < w['baseHeight'] < w['height'] == w['cutHeight']):
            fail('Invalid railing height '+w['id'])
    for r in rooms.values():
        if r['floorMaterial'] not in materials:
            fail('Unknown floor material '+r['id'])
    for o in d['doors']+d['windows']:
        if o['wallId'] not in walls:
            fail('Unknown wall for '+o['id'])
            continue
        w = walls[o['wallId']]
        _,_,_,length = frame(w)
        lo,hi = o['offset']-o['width']/2,o['offset']+o['width']/2
        if not (0 <= lo < hi <= length):
            fail('Opening outside wall '+o['id'])
        bottom = o.get('sill',0)
        if bottom < 0 or bottom+o['height'] > w['height']:
            fail('Opening exceeds wall height '+o['id'])
        openings.setdefault(w['id'],[]).append((lo,hi,o['id']))
    for wid, intervals in openings.items():
        intervals.sort()
        for a,b in zip(intervals,intervals[1:]):
            if a[1] > b[0]+EPS:
                fail('Overlapping openings '+a[2]+' / '+b[2])
    for f in d['furniture']:
        if f['roomId'] not in rooms:
            fail('Unknown room '+f['id'])
            continue
        if f.get('elevation',-1)<0 or min(f['size'].values())<=0:
            fail('Invalid size/elevation '+f['id'])
        # All draft rooms are axis-aligned rectangles bounded by wall centre lines.
        x0,z0,x1,z1 = bounds(rooms[f['roomId']]['polygon'])
        if any(x<x0-EPS or x>x1+EPS or z<z0-EPS or z>z1+EPS for x,z in footprint(f)):
            fail('Furniture outside room '+f['id'])
        mount = f.get('wallMount')
        if mount:
            if mount['wallId'] not in walls or mount['side'] not in ('left','right'):
                fail('Invalid wall mount '+f['id'])
                continue
            w = walls[mount['wallId']]
            a,u,n,length = frame(w)
            sign = 1 if mount['side']=='right' else -1
            rel = (f['position'][0]-a[0],f['position'][1]-a[1])
            along,normal = dot(rel,u),dot(rel,n)*sign
            if not (0 <= along <= length and abs(normal-w['thickness']/2-f['size']['d']/2) <= 1):
                fail('Mount not on wall face '+f['id'])
            if f['elevation']+f['size']['h'] > w['height']:
                fail('Mount exceeds wall height '+f['id'])
            if f['elevation']+f['size']['h'] > w['cutHeight']:
                fail('Mount clipped in edit view '+f['id'])
            for lo,hi,oid in openings.get(w['id'],[]):
                if along+f['size']['w']/2 > lo and along-f['size']['w']/2 < hi:
                    fail('Mount overlaps opening '+f['id']+' / '+oid)
    for f in d['furniture']:
        if f.get('wallMount') or f['type']=='rug':
            continue
        for w in walls.values():
            if f.get('elevation',0)>=w['height']:
                continue
            half=w['thickness']/2
            _,_,_,length=frame(w)
            if intersects(footprint(f),strip(w,0,length,-half,half)):
                fail('Furniture intersects wall '+f['id']+' / '+w['id'])
    # Flat rugs and objects above the floor do not obstruct walking.
    blockers = [f for f in d['furniture'] if f.get('elevation',0)==0
                and f['type']!='rug' and not f.get('wallMount')]
    for o in d['doors']:
        if o['wallId'] not in walls:
            continue
        w = walls[o['wallId']]
        half = w['thickness']/2
        lo,hi = o['offset']-o['width']/2,o['offset']+o['width']/2
        for side in (-1,1):
            t0,t1 = sorted((side*half,side*(half+900)))
            zone = strip(w,lo,hi,t0,t1)
            for f in blockers:
                if intersects(zone,footprint(f)):
                    fail('Door 900mm clearance '+o['id']+' / '+f['id']+' side '+str(side))
    for o in d['windows']:
        if o['wallId'] not in walls:
            continue
        w = walls[o['wallId']]
        half = w['thickness']/2
        lo,hi = o['offset']-o['width']/2,o['offset']+o['width']/2
        for side in (-1,1):
            t0,t1 = sorted((side*half,side*(half+500)))
            zone = strip(w,lo,hi,t0,t1)
            for f in blockers:
                if f['size']['h']>=1200 and intersects(zone,footprint(f)):
                    fail('Window 500mm high furniture '+o['id']+' / '+f['id'])
    # Find room connections at openings, and at shared boundaries with no wall.
    boxes = {k:bounds(r['polygon']) for k,r in rooms.items()}
    graph = {k:set() for k in rooms}
    def at(p):
        return [k for k,(x0,z0,x1,z1) in boxes.items() if x0 < p[0] < x1 and z0 < p[1] < z1]
    entry=next((o for o in d['doors'] if o['id']=='d-entry'),None)
    if not entry or entry.get('type')!='entry' or entry['wallId'] not in walls:
        fail('Missing exterior entry')
    else:
        w=walls[entry['wallId']]
        a,u,n,_=frame(w)
        t=w['thickness']/2+1
        sides=[at(point(a,u,n,entry['offset'],s*t)) for s in (-1,1)]
        if w['kind']!='exterior' or not any('foyer' in side for side in sides):
            fail('Entry must lead into foyer')
    for o in d['doors']:
        if o['wallId'] not in walls or o['width'] < 700:
            continue
        w = walls[o['wallId']]
        a,u,n,_ = frame(w)
        t = w['thickness']/2+1
        sides = [at(point(a,u,n,o['offset'],s*t)) for s in (-1,1)]
        if all(sides):
            for i in sides[0]:
                for j in sides[1]:
                    graph[i].add(j); graph[j].add(i)
        elif o['id']!='d-entry':
            fail('Opening does not connect two rooms '+o['id'])
    # Shared rectangular boundaries without a wall are open to travel.
    keys = list(boxes)
    for i,k in enumerate(keys):
        ax,az,bx,bz = boxes[k]
        for l in keys[i+1:]:
            cx,cz,dx,dz = boxes[l]
            segment = None
            if bx==cx or dx==ax:
                x = bx if bx==cx else ax
                low,high = max(az,cz),min(bz,dz)
                segment = ((x,low),(x,high))
            elif bz==cz or dz==az:
                z = bz if bz==cz else az
                low,high = max(ax,cx),min(bx,dx)
                segment = ((low,z),(high,z))
            if not segment or high-low<700:
                continue
            p,q = segment
            # Test midpoint and endpoints of intervals split at wall endpoints.
            axis = 1 if p[0]==q[0] else 0
            cuts = [p[axis],q[axis]]
            for w in walls.values():
                if w['start'][1-axis]==p[1-axis] and w['end'][1-axis]==p[1-axis]:
                    cuts += [max(p[axis],min(q[axis],w[v][axis])) for v in ('start','end')]
            cuts = sorted(set(cuts))
            for lo,hi in zip(cuts,cuts[1:]):
                if hi-lo<700:
                    continue
                mid=(lo+hi)/2
                covered=any(w['start'][1-axis]==p[1-axis] and w['end'][1-axis]==p[1-axis]
                            and min(w['start'][axis],w['end'][axis])<=mid<=max(w['start'][axis],w['end'][axis])
                            for w in walls.values())
                if not covered:
                    graph[k].add(l);graph[l].add(k)
    seen={'foyer'} if 'foyer' in rooms else set()
    todo=list(seen)
    while todo:
        for nxt in graph[todo.pop()]:
            if nxt not in seen and nxt!='study':
                seen.add(nxt);todo.append(nxt)
    required={'living','dining','kitchen','bed-a','bed-b','bath-a'}
    if required-seen:
        fail('Unreachable without study: '+', '.join(sorted(required-seen)))
    license_path=ROOT/'reference/floorplan-3d-LICENSE.txt'
    if not license_path.exists() or 'Copyright (c) 2026 wuyi' not in license_path.read_text() or 'MIT License' not in license_path.read_text():
        fail('Missing upstream MIT license notice')
    upstream=ROOT/'docs/upstream-floorplan3d.md'
    if not upstream.exists() or '730ec09' not in upstream.read_text():
        fail('Missing upstream reference')
    return errors, seen


def svg(d):
    W = max(max(w['start'][0], w['end'][0]) for w in d['walls'])
    H = max(max(w['start'][1], w['end'][1]) for w in d['walls'])
    s=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="-700 -850 '+str(W+4500)+' '+str(H+2300)+'" role="img" aria-labelledby="title desc">',
       '<title id="title">房间布局修订草案</title><desc id="desc">北在上，单位毫米，编号对应 room.json。黑色栏杆固定为半高，门洞无门扇。</desc>',
       '<rect x="-700" y="-850" width="'+str(W+4500)+'" height="'+str(H+2300)+'" fill="#faf6ee"/>',
       '<g font-family="Arial, PingFang SC, Microsoft YaHei, sans-serif">']
    def rect(x,z,w,h,c,extra=''):
        return f'<rect x="{x}" y="{z}" width="{w}" height="{h}" fill="{c}" {extra}/>'
    def label(x,z,t,size=170,anchor='middle',color='#41382e'):
        return f'<text x="{x}" y="{z}" font-size="{size}" fill="{color}" text-anchor="{anchor}">{escape(str(t))}</text>'
    def line(a,b,color,width):
        return f'<line x1="{a[0]}" y1="{a[1]}" x2="{b[0]}" y2="{b[1]}" stroke="{color}" stroke-width="{width}"/>'
    for r in d['rooms']:
        x,z,x1,z1=bounds(r['polygon'])
        s.append(rect(x,z,x1-x,z1-z,'#d8b573' if r['floorMaterial']=='oak' else '#c8b79a'))
    wm={w['id']:w for w in d['walls']}
    for w in wm.values():
        s.append(line(w['start'],w['end'],'#776b5e',w['thickness']))
        if w['kind']=='railing':
            s.append(line(w['start'],w['end'],'#282825',45))
            a,u,n,L=frame(w)
            for t in range(0,int(L)+1,250):
                s.append(line(point(a,u,n,t,-75),point(a,u,n,t,75),'#282825',35))
    for o in d['doors']+d['windows']:
        w=wm[o['wallId']];a,u,n,_=frame(w)
        lo,hi=o['offset']-o['width']/2,o['offset']+o['width']/2
        s.append(line(point(a,u,n,lo,0),point(a,u,n,hi,0),
                      '#77b8c5' if o in d['windows'] else '#faf6ee',w['thickness']+8))
    for f in sorted(d['furniture'],key=lambda f:f.get('elevation',0)):
        x,z=f['position'];w,h=f['size']['w'],f['size']['d'];c=f['color']
        s.append(f'<g transform="translate({x} {z}) rotate({f["rotation"]})">')
        if f['type']=='plant':
            s.append(f'<circle r="{min(w,h)/2}" fill="{c}" stroke="#496143" stroke-width="20"/>')
        else:
            s.append(rect(-w/2,-h/2,w,h,c,'stroke="#796450" stroke-width="16"'))
            if f['type']=='bed':
                s.append(rect(-w*.43,-h*.42,w*.86,h*.23,'#f6ead4'))
                s.append(rect(-w*.46,-h*.1,w*.92,h*.57,'#c99d58'))
            if f['type'] in ('sofa','armchair','chair'):
                s.append(rect(-w*.43,-h*.43,w*.86,h*.22,'#5b6023'))
        s.append('</g>')
    for f in d['furniture']:
        x,z=f['position']
        s.append(label(x,z+45,f['id'],120))
    for r in d['rooms']:
        x,z,x1,z1=bounds(r['polygon'])
        s.append(label((x+x1)/2,z+220,r['name'],190))
    s += [line((0,-350),(W,-350),'#65594b',18),label(W/2,-420,str(W)+' mm',210),
          line((-350,0),(-350,H),'#65594b',18),
          '<text transform="translate(-420 '+str(H/2)+') rotate(-90)" text-anchor="middle" font-size="210">'+str(H)+' mm</text>',
          label(W+800,0,'北 ↑',240,'start'),label(W+800,500,'布局修订',300,'start'),
          label(W+800,850,'单位 mm · 无门扇',170,'start'),
          label(W+800,1200,'蓝色为窗，黑线为栏杆',170,'start'),
          label(W+800,1550,'家具编号对应 room.json',170,'start')]
    for i,f in enumerate(d['furniture']):
        s.append(label(W+800,1950+i*205,f['id']+'  '+f['type'],150,'start'))
    s.append('</g></svg>')
    (ROOT/'docs/layout.svg').write_text('\n'.join(s)+'\n')


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--svg',action='store_true')
    args=parser.parse_args()
    data=json.loads(DATA.read_text())
    errors,seen=check(data)
    if errors:
        print('\n'.join(errors))
        raise SystemExit(1)
    if args.svg:
        svg(data)
    print('PASS: mm, IDs, references, openings, room bounds, door clearance, window clearance, MIT notice')
    print('Reachable from foyer without study: '+', '.join(sorted(seen)))
