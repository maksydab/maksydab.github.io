const imagecache = new Map<string, HTMLImageElement>();

function getimage(url: string): HTMLImageElement {
    let img = imagecache.get(url);

    if (!img) {
        img = new Image();

        img.onerror = () => {
            console.error("image passed to graph not found:", url);

            img!.src = "data:image/svg+xml," + encodeURIComponent(`
                <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64">
                    <rect x="0" y="0" width="32" height="32" fill="#ff00ff"/>
                    <rect x="32" y="0" width="32" height="32" fill="#000000"/>
                    <rect x="0" y="32" width="32" height="32" fill="#000000"/>
                    <rect x="32" y="32" width="32" height="32" fill="#ff00ff"/>
                </svg>
            `);
        };

        img.src = url;
        imagecache.set(url, img);
    }

    return img;
}
export class Node {
    title: string;
    connections: Node[];
    onclick: Function;
    imgurl: string;
    x: number;
    y: number;
    w: number;
    h: number;
    vx: number = 0;
    vy: number = 0;
    connection_slack: number = 95;
    id: number = 0;
    selected: boolean = false;
    padding:number = 10;
    trans:boolean = false;
    constructor(
        title: string,
        imgurl: string,
        connections: Node[],
        onclick: Function,
        w = 48,
        h = 48,
        connection_slack = 95,
        trans = false
    ) {
        this.title = title;
        this.connections = connections;
        this.onclick = onclick;
        this.imgurl = imgurl;
        this.x = Math.random() * 50 - 30;
        this.y = Math.random() * 50 - 30;
        this.w = w;
        this.h = h;
        this.id = Math.random() * 100000000;
        this.connection_slack = connection_slack;
        this.trans=trans;
    }
}

export class Graph {
    nodes: Node[];
    cnv: HTMLCanvasElement = document.createElement("canvas");
    ctx: CanvasRenderingContext2D;

    cx: number = 0;
    cy: number = 0;
    zoom: number = 1;

    gravitationalConstant = -2000;
    centralGravity = 0.3;
    gravityRamp = 100;
    springConstant = 0.04;
    damping = 0.15;
    timestep = 0.5;
    maxVelocity = 50;
    restThreshold = 0.01;
    edgeStiffness = 60;
    edgeDamping = 11;
    maxEdgeBend = 0.6;
    font = "8px Arial"
    font_color = "#fff";
    connection_color: string = "#00aaff7c";
    dot_color = "#77767621"
    private allnodes = new Map<number, Node>();
    private minZoom = 0.2;
    private maxZoom = 5;

    private pointers = new Map<number, { x: number; y: number }>();
    private draggingNode: Node | null = null;
    private dragOffset = { x: 0, y: 0 };
    private lastDragPosition = { x: 0, y: 0 };
    private dragVelocity = { x: 0, y: 0 };
    private lt: number;
    private lastDragTime = 0;
    spacingStrength = 0.5;
    private parentOf = new Map<Node, Node>();
    private edgeState = new Map<string, { x: number; y: number; vx: number; vy: number }>();
    private backcnv:HTMLCanvasElement = document.createElement("canvas");
    private backctx:CanvasRenderingContext2D;
    private acnv:HTMLCanvasElement;
    private actx:CanvasRenderingContext2D;
    private drawback:boolean;
    private pressedNode: Node | null = null;
    private pointerStart = { x: 0, y: 0 };
    private pointerMoved = false;
    constructor(nodes: Node[], canvas: HTMLCanvasElement, draw_back:boolean) {
        this.nodes = nodes;
        this.lt = performance.now();

        const actx = canvas.getContext("2d");

        if (!actx) {
            throw new Error("couldn't initialize canvas context");
        }

        this.actx = actx;
        const ctx = this.cnv.getContext("2d");

        if (!ctx) {
            throw new Error("couldn't initialize canvas context");
        }

        this.ctx = ctx;
        const bctxx = this.backcnv.getContext("2d")
        if (!bctxx) {
                throw new Error("couldn't initialize background canvas context");
        }

        this.backctx = bctxx;
        
        canvas.style.touchAction = "none";
        this.drawback=draw_back;
        this.acnv=canvas;
        this.addEventListeners();
    }

    private addEventListeners() {
        this.acnv.addEventListener("wheel", this.handleWheel, { passive: false });
        this.acnv.addEventListener("pointerdown", this.handlePointerDown);
        this.acnv.addEventListener("pointermove", this.handlePointerMove);
        this.acnv.addEventListener("pointerup", this.handlePointerUp);
        this.acnv.addEventListener("pointercancel", this.handlePointerUp);
        this.acnv.addEventListener("gesturestart", (e) => e.preventDefault());
        this.acnv.addEventListener("gesturechange", (e) => e.preventDefault());
        this.acnv.addEventListener("gestureend", (e) => e.preventDefault());
        this.acnv.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
        this.acnv.addEventListener("pointermove", this.handlePointerHover);
    }

    private handleWheel = (e: WheelEvent) => {
        e.preventDefault();

        const p = this.toScreen(e.clientX, e.clientY);
        const factor = Math.exp(-e.deltaY * 0.001);

        this.zoomAt(p.x, p.y, this.zoom * factor);
    };

    private handlePointerDown = (e: PointerEvent) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;

        this.acnv.setPointerCapture(e.pointerId);

        this.pointers.set(e.pointerId, {
            x: e.clientX,
            y: e.clientY
        });

        if (this.pointers.size === 1) {
            const p = this.toWorld(e.clientX, e.clientY);
            const node = this.getNodeAt(p.x, p.y);

            this.pressedNode = node;
            this.pointerStart = {
                x: e.clientX,
                y: e.clientY
            };
            this.pointerMoved = false;

            if (node) {
                this.draggingNode = node;

                this.dragOffset.x = p.x - node.x;
                this.dragOffset.y = p.y - node.y;

                this.lastDragPosition = { x: p.x, y: p.y };
                this.dragVelocity = { x: 0, y: 0 };
                this.lastDragTime = performance.now();
            }
        } else {
            this.draggingNode = null;
            this.pressedNode = null;
        }
    };

    private handlePointerMove = (e: PointerEvent) => {
        const prev = this.pointers.get(e.pointerId);
        if (!prev) return;
        if ((Math.hypot(e.clientX - this.pointerStart.x,e.clientY - this.pointerStart.y) > (e.pointerType === "mouse" ? 6 : 12))){
            this.pointerMoved = true;
        }
        if (this.pointers.size === 1) {
            if (this.draggingNode) {
                const p = this.toWorld(e.clientX, e.clientY);

                const now = performance.now();
                const dt = Math.max((now - this.lastDragTime) / 1000, 0.001);

                this.dragVelocity.x = (p.x - this.lastDragPosition.x) / dt;
                this.dragVelocity.y = (p.y - this.lastDragPosition.y) / dt;

                this.draggingNode.x = p.x - this.dragOffset.x;
                this.draggingNode.y = p.y - this.dragOffset.y;

                this.lastDragPosition = p;
                this.lastDragTime = now;
            } else {
                const dx = (e.clientX - prev.x) * this.scaleX();
                const dy = (e.clientY - prev.y) * this.scaleY();

                this.cx += dx / this.zoom;
                this.cy += dy / this.zoom;
            }
        } else if (this.pointers.size === 2) {
            const entries = [...this.pointers.entries()];

            const a = entries[0][1];
            const b = entries[1][1];

            const newA = entries[0][0] === e.pointerId ? { x: e.clientX, y: e.clientY } : a;
            const newB = entries[1][0] === e.pointerId ? { x: e.clientX, y: e.clientY } : b;

            const oldMid = this.toScreen((a.x + b.x) / 2, (a.y + b.y) / 2);
            const newMid = this.toScreen((newA.x + newB.x) / 2, (newA.y + newB.y) / 2);

            const oldDist = Math.hypot(a.x - b.x, a.y - b.y);
            const newDist = Math.hypot(newA.x - newB.x, newA.y - newB.y);

            if (oldDist > 0) {
                const worldX = oldMid.x / this.zoom - this.cx;
                const worldY = oldMid.y / this.zoom - this.cy;

                this.zoom = this.clampZoom(this.zoom * (newDist / oldDist));

                this.cx = newMid.x / this.zoom - worldX;
                this.cy = newMid.y / this.zoom - worldY;
            }
        }

        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };
    private handlePointerHover = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;

        const p = this.toWorld(e.clientX, e.clientY);
        const node = this.getNodeAt(p.x, p.y);

        this.acnv.style.cursor = node ? "pointer" : "default";
    };
    private handlePointerUp = (e: PointerEvent) => {
        if (e.type === "pointerup" &&this.pressedNode &&!this.pointerMoved &&this.pointers.size === 1) {
            this.pressedNode.onclick();
        }
        if (this.draggingNode && this.pointers.size === 1) {
            this.draggingNode.vx = this.dragVelocity.x / (60 * this.timestep);
            this.draggingNode.vy = this.dragVelocity.y / (60 * this.timestep);
        }
        
        this.pointers.delete(e.pointerId);

        if (this.acnv.hasPointerCapture(e.pointerId)) {
            this.acnv.releasePointerCapture(e.pointerId);
        }

        this.draggingNode = null;
    };

    private getNodeAt(x: number, y: number): Node | null {
        const nodes = [...this.allnodes.values()].reverse();

        for (const node of nodes) {
            if (
                x >= node.x &&
                x <= node.x + node.w &&
                y >= node.y &&
                y <= node.y + node.h
            ) {
                return node;
            }
        }

        return null;
    }

    private scaleX() {
        return this.acnv.width / this.acnv.getBoundingClientRect().width;
    }

    private scaleY() {
        return this.acnv.height / this.acnv.getBoundingClientRect().height;
    }

    private toScreen(clientX: number, clientY: number) {
        const rect = this.acnv.getBoundingClientRect();

        return {
            x: (clientX - rect.left) * (this.cnv.width / rect.width) - this.cnv.width / 2,
            y: (clientY - rect.top) * (this.cnv.height / rect.height) - this.cnv.height / 2
        };
    }

    private toWorld(clientX: number, clientY: number) {
        const p = this.toScreen(clientX, clientY);

        return {
            x: p.x / this.zoom - this.cx,
            y: p.y / this.zoom - this.cy
        };
    }

    private clampZoom(z: number) {
        if (!isFinite(z)) return this.zoom;
        return Math.max(this.minZoom, Math.min(this.maxZoom, z));
    }

    private zoomAt(sx: number, sy: number, newZoom: number) {
        const worldX = sx / this.zoom - this.cx;
        const worldY = sy / this.zoom - this.cy;

        this.zoom = this.clampZoom(newZoom);

        this.cx = sx / this.zoom - worldX;
        this.cy = sy / this.zoom - worldY;
    }

    private collect(n: Node, visited: Set<Node>, parent: Node | null) {
        if (visited.has(n)) return;

        visited.add(n);
        this.allnodes.set(n.id, n);

        if (parent) {
            this.parentOf.set(n, parent);
        }

        for (const c of n.connections) {
            this.collect(c, visited, n);
        }
    }
    private restLength(a: Node, b: Node): number {
        if (this.parentOf.get(b) === a) return b.connection_slack;
        if (this.parentOf.get(a) === b) return a.connection_slack;
        return (a.connection_slack + b.connection_slack) / 2;
    }

    private edgeKey(a: Node, b: Node): string {
        return a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
    }

    private simulate(dt: number) {
        const nodes = [...this.allnodes.values()];
        const index = new Map<Node, number>();
        nodes.forEach((n, i) => index.set(n, i));

        const fx = new Array<number>(nodes.length).fill(0);
        const fy = new Array<number>(nodes.length).fill(0);

        for (let i = 0; i < nodes.length; i++) {
            const a = nodes[i];
            const ax = a.x + a.w / 2;
            const ay = a.y + a.h / 2;

            for (let j = i + 1; j < nodes.length; j++) {
                const b = nodes[j];

                let dx = b.x + b.w / 2 - ax;
                let dy = b.y + b.h / 2 - ay;
                let dist = Math.hypot(dx, dy);

                if (dist < 0.1) {
                    dx = Math.random() - 0.5;
                    dy = Math.random() - 0.5;
                    dist = Math.hypot(dx, dy);
                }

                const f = this.gravitationalConstant / (dist * dist * dist);

                fx[i] += dx * f;
                fy[i] += dy * f;
                fx[j] -= dx * f;
                fy[j] -= dy * f;
            }
        }
        for (const a of nodes) {
            const i = index.get(a)!;

            for (const b of a.connections) {
                const j = index.get(b);
                if (j === undefined) continue;

                const dx = b.x + b.w / 2 - (a.x + a.w / 2);
                const dy = b.y + b.h / 2 - (a.y + a.h / 2);
                const dist = Math.hypot(dx, dy) || 0.1;

                const stretch = dist - this.restLength(a, b);
                const f = -(this.springConstant * stretch) / dist;

                fx[i] -= dx * f;
                fy[i] -= dy * f;
                fx[j] += dx * f;
                fy[j] += dy * f;
            }
        }
        const children = new Map<Node, Node[]>();
        for (const [child, parent] of this.parentOf) {
            if (!children.has(parent)) children.set(parent, []);
            children.get(parent)!.push(child);
        }

        const wrap = (a: number) => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;

        for (const [p, kids] of children) {
            const n = kids.length;
            if (n < 2) continue;

            const px = p.x + p.w / 2;
            const py = p.y + p.h / 2;
            const step2 = (2 * Math.PI) / n;

            const angleOf = (c: Node) => Math.atan2(c.y + c.h / 2 - py, c.x + c.w / 2 - px);
            kids.sort((u, v) => angleOf(u) - angleOf(v));

            let sx = 0;
            let sy = 0;
            kids.forEach((c, k) => {
                const off = angleOf(c) - k * step2;
                sx += Math.cos(off);
                sy += Math.sin(off);
            });
            const base = Math.atan2(sy, sx);

            kids.forEach((c, k) => {
                const ci = index.get(c)!;
                const cx = c.x + c.w / 2 - px;
                const cy = c.y + c.h / 2 - py;
                const radius = Math.hypot(cx, cy) || 1;
                const err = wrap(base + k * step2 - angleOf(c));

                const f = this.spacingStrength * err;
                const tx = -cy / radius;
                const ty = cx / radius;

                fx[ci] += tx * f;
                fy[ci] += ty * f;
            });
        }
        if (nodes.length > 0) {
            let mx = 0;
            let my = 0;
            for (let i = 0; i < nodes.length; i++) {
                mx += fx[i];
                my += fy[i];
            }
            mx /= nodes.length;
            my /= nodes.length;
            for (let i = 0; i < nodes.length; i++) {
                fx[i] -= mx;
                fy[i] -= my;
            }
        }
        for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            const ox = n.x + n.w / 2;
            const oy = n.y + n.h / 2;
            const d = Math.hypot(ox, oy) || 1;
            const pull = this.centralGravity * Math.min(1, d / this.gravityRamp);

            fx[i] -= (ox / d) * pull;
            fy[i] -= (oy / d) * pull;
        }

        const step = this.timestep * Math.min(dt * 60, 3);

        for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];

            if (n === this.draggingNode) {
                n.vx = 0;
                n.vy = 0;
                continue;
            }

            n.vx += (fx[i] - this.damping * n.vx) * step;
            n.vy += (fy[i] - this.damping * n.vy) * step;

            n.vx = Math.max(-this.maxVelocity, Math.min(this.maxVelocity, n.vx));
            n.vy = Math.max(-this.maxVelocity, Math.min(this.maxVelocity, n.vy));

            if (Math.abs(n.vx) < this.restThreshold) n.vx = 0;
            if (Math.abs(n.vy) < this.restThreshold) n.vy = 0;

            n.x += n.vx * step;
            n.y += n.vy * step;
        }
    }

    private updateEdges(dt: number) {
        const alive = new Set<string>();

        for (const a of this.allnodes.values()) {
            for (const b of a.connections) {
                if (!this.allnodes.has(b.id)) continue;

                const key = this.edgeKey(a, b);
                if (alive.has(key)) continue;
                alive.add(key);

                const mx = (a.x + a.w / 2 + b.x + b.w / 2) / 2;
                const my = (a.y + a.h / 2 + b.y + b.h / 2) / 2;

                const e = this.edgeState.get(key);
                if (!e) {
                    this.edgeState.set(key, { x: mx, y: my, vx: 0, vy: 0 });
                    continue;
                }

                const ax = (mx - e.x) * this.edgeStiffness - e.vx * this.edgeDamping;
                const ay = (my - e.y) * this.edgeStiffness - e.vy * this.edgeDamping;

                e.vx += ax * dt;
                e.vy += ay * dt;
                e.x += e.vx * dt;
                e.y += e.vy * dt;
            }
        }

        for (const key of this.edgeState.keys()) {
            if (!alive.has(key)) this.edgeState.delete(key);
        }
    }

    drawNode(n: Node) {
        //this.ctx.clearRect(n.x,n.y,n.w,n.h)
        this.ctx.drawImage(getimage(n.imgurl), n.x, n.y, n.w, n.h);
        this.ctx.font = this.font
        this.ctx.textAlign="center";
        this.ctx.fillStyle=this.font_color;
        this.ctx.fillText(n.title,n.x+n.w/2,n.y+n.h+n.padding);
    }

    drawEdges() {
        const seen = new Set<string>();

        this.ctx.save();
        this.ctx.strokeStyle = this.connection_color;
        this.ctx.lineWidth = 0.8;
        this.ctx.lineCap = "round";

        for (const a of this.allnodes.values()) {
            for (const b of a.connections) {
                if (!this.allnodes.has(b.id)) continue;

                const key = this.edgeKey(a, b);
                if (seen.has(key)) continue;
                seen.add(key);

                const ax = a.x + a.w / 2;
                const ay = a.y + a.h / 2;
                const bx = b.x + b.w / 2;
                const by = b.y + b.h / 2;

                const mx = (ax + bx) / 2;
                const my = (ay + by) / 2;
                const len = Math.hypot(bx - ax, by - ay) || 1;

                const e = this.edgeState.get(key);
                let qx = e ? e.x : mx;
                let qy = e ? e.y : my;

                const ox = qx - mx;
                const oy = qy - my;
                const od = Math.hypot(ox, oy);
                const maxOff = len * this.maxEdgeBend;
                if (od > maxOff) {
                    qx = mx + (ox / od) * maxOff;
                    qy = my + (oy / od) * maxOff;
                }

                this.ctx.beginPath();
                this.ctx.moveTo(ax, ay);
                this.ctx.quadraticCurveTo(qx, qy, bx, by);
                this.ctx.stroke();
            }
            if (a.trans){
                this.ctx.clearRect(a.x,a.y,a.w,a.h);
            }
        }

        this.ctx.restore();
    }

    draw() {
        if (!isFinite(this.zoom) || this.zoom <= 0) this.zoom = 1;
        if (!isFinite(this.cx)) this.cx = 0;
        if (!isFinite(this.cy)) this.cy = 0;
        this.zoom = this.clampZoom(this.zoom);
        this.cx = Math.max(-1e6, Math.min(1e6, this.cx));
        this.cy = Math.max(-1e6, Math.min(1e6, this.cy));

        if (this.cnv.width !== this.acnv.width) this.cnv.width=this.acnv.width
        if (this.cnv.height !== this.acnv.height) this.cnv.height=this.acnv.height
        if (this.backcnv.width !== this.acnv.width) this.backcnv.width=this.acnv.width
        if (this.backcnv.height !== this.acnv.height) this.backcnv.height=this.acnv.height

        const now = performance.now();
        const dt = Math.min((now - this.lt) / 1000, 0.05);
        this.lt = now;

        this.allnodes.clear();
        this.parentOf.clear();

        const visited = new Set<Node>();
        for (const node of this.nodes) {
            this.collect(node, visited, null);
        }

        this.simulate(dt);
        this.updateEdges(dt);
        if (this.drawback) {
            this.backctx.fillStyle = this.dot_color;
            this.backctx.clearRect(0, 0, this.backcnv.width, this.backcnv.height);

            const bs = 25; 
            const dotRadius = 2;
            const zoom = this.zoom || 1;
            const halfW = this.cnv.width / 2;
            const halfH = this.cnv.height / 2;
            const minWorldX = -halfW / zoom - this.cx;
            const maxWorldX = halfW / zoom - this.cx;
            const minWorldY = -halfH / zoom - this.cy;
            const maxWorldY = halfH / zoom - this.cy;
            const startX = Math.floor(minWorldX / bs) * bs;
            const startY = Math.floor(minWorldY / bs) * bs;
            const drawRadius = Math.max(0.75, dotRadius * zoom);
            const cols = (maxWorldX + bs - startX) / bs;
            const rows = (maxWorldY + bs - startY) / bs;
            if (isFinite(cols) && isFinite(rows) && cols * rows < 60000) {
                this.backctx.beginPath();
                for (let wx = startX; wx <= maxWorldX + bs; wx += bs) {
                    const sx = (wx + this.cx) * zoom + halfW;
                    for (let wy = startY; wy <= maxWorldY + bs; wy += bs) {
                        const sy = (wy + this.cy) * zoom + halfH;
                        this.backctx.moveTo(sx + drawRadius, sy);
                        this.backctx.arc(sx, sy, drawRadius, 0, Math.PI * 2);
                    }
                }
                this.backctx.fill();
            }
        }
        this.ctx.clearRect(0, 0, this.cnv.width, this.cnv.height);

        this.ctx.save();

        this.ctx.translate(this.cnv.width / 2, this.cnv.height / 2);
        this.ctx.scale(this.zoom, this.zoom);
        this.ctx.translate(this.cx, this.cy);

        this.drawEdges();

        for (const node of this.allnodes.values()) {
            this.drawNode(node);
        }

        this.ctx.restore();
        this.actx.clearRect(0, 0, this.acnv.width, this.acnv.height);
        this.actx.drawImage(this.backcnv,0,0);
        this.actx.drawImage(this.cnv,0,0);
    }
}