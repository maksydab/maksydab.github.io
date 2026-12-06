const boxes = [...document.querySelectorAll(".box")];

let focusedbox = null;
let normallayout = [];
let focusTimer = null;

const stageDelay = 30;

function weight(box) {
    if (box.classList.contains("big")) return 5;
    if (box.classList.contains("medium")) return 2.5;
    return 1;
}

function shuffle(items) {
    const result = [...items];

    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }

    return result;
}

const order = shuffle(boxes);

function setrect(box, rect) {
    box.style.left = rect.x + "px";
    box.style.top = rect.y + "px";
    box.style.width = rect.w + "px";
    box.style.height = rect.h + "px";
}

function fill(items, rect) {
    if (items.length === 1) {
        return [{
            box: items[0],
            x: rect.x,
            y: rect.y,
            w: rect.w,
            h: rect.h
        }];
    }

    const total = items.reduce((sum, box) => sum + weight(box), 0);

    let acc = 0;
    let cut = 1;

    for (let i = 0; i < items.length - 1; i++) {
        acc += weight(items[i]);
        cut = i + 1;
        if (acc >= total / 2) break;
    }

    const a = items.slice(0, cut);
    const b = items.slice(cut);
    const ratio = a.reduce((sum, box) => sum + weight(box), 0) / total;

    if (rect.w >= rect.h) {
        const aw = rect.w * ratio;

        return [
            ...fill(a, { x: rect.x, y: rect.y, w: aw, h: rect.h }),
            ...fill(b, { x: rect.x + aw, y: rect.y, w: rect.w - aw, h: rect.h })
        ];
    }

    const ah = rect.h * ratio;

    return [
        ...fill(a, { x: rect.x, y: rect.y, w: rect.w, h: ah }),
        ...fill(b, { x: rect.x, y: rect.y + ah, w: rect.w, h: rect.h - ah })
    ];
}

function assignSides(items) {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const mobile = width <= 700;

    const sides = mobile
        ? ["top", "bottom"]
        : ["top", "right", "bottom", "left"];

    const groups = {};
    sides.forEach(side => {
        groups[side] = [];
    });

    items.forEach(item => {
        const dx = (item.x + item.w / 2 - width / 2) / width;
        const dy = (item.y + item.h / 2 - height / 2) / height;

        if (mobile) {
            item.side = dy < 0 ? "top" : "bottom";
        } else {
            item.side = Math.abs(dy) > Math.abs(dx)
                ? (dy < 0 ? "top" : "bottom")
                : (dx < 0 ? "left" : "right");
        }

        groups[item.side].push(item);
    });

    sides.forEach(side => {
        if (groups[side].length) return;

        const donor = Object.values(groups)
            .sort((a, b) => b.length - a.length)[0];

        if (donor.length > 1) {
            const moved = donor.pop();
            moved.side = side;
            groups[side].push(moved);
        }
    });

    return items;
}

function arrange() {
    normallayout = fill(order, {
        x: 0,
        y: 0,
        w: window.innerWidth,
        h: window.innerHeight
    });

    if (focusedbox) {
        renderfocus(false);
    } else {
        normallayout.forEach(item => {
            setrect(item.box, item);
        });
    }
}

function getFocusRect() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const mobile = width <= 700;

    return mobile
        ? {
            x: 0,
            y: height * 0.17,
            w: width,
            h: height * 0.66
        }
        : {
            x: width * 0.17,
            y: height * 0.15,
            w: width * 0.66,
            h: height * 0.7
        };
}

function getSideRect(side, focus) {
    const width = window.innerWidth;
    const height = window.innerHeight;

    if (side === "top") {
        return {
            x: 0,
            y: 0,
            w: width,
            h: focus.y
        };
    }

    if (side === "bottom") {
        return {
            x: 0,
            y: focus.y + focus.h,
            w: width,
            h: height - focus.y - focus.h
        };
    }

    if (side === "left") {
        return {
            x: 0,
            y: focus.y,
            w: focus.x,
            h: focus.h
        };
    }

    return {
        x: focus.x + focus.w,
        y: focus.y,
        w: width - focus.x - focus.w,
        h: focus.h
    };
}

function getFirstStage(item, focus) {
    const width = window.innerWidth;
    const height = window.innerHeight;

    const rect = {
        x: item.x,
        y: item.y,
        w: item.w,
        h: item.h
    };

    if (item.side === "top") {
        rect.y = 0;
        rect.h = Math.min(item.h, focus.y);
    }

    if (item.side === "bottom") {
        rect.h = Math.min(
            item.h,
            height - focus.y - focus.h
        );
        rect.y = height - rect.h;
    }

    if (item.side === "left") {
        rect.x = 0;
        rect.w = Math.min(item.w, focus.x);
        rect.h = Math.min(item.h, focus.h);
        rect.y = Math.max(
            focus.y,
            Math.min(item.y, focus.y + focus.h - rect.h)
        );
    }

    if (item.side === "right") {
        rect.w = Math.min(
            item.w,
            width - focus.x - focus.w
        );
        rect.x = width - rect.w;
        rect.h = Math.min(item.h, focus.h);
        rect.y = Math.max(
            focus.y,
            Math.min(item.y, focus.y + focus.h - rect.h)
        );
    }

    return rect;
}

function getExpandedLayout(others, focus) {
    const groups = {
        top: [],
        right: [],
        bottom: [],
        left: []
    };

    others.forEach(item => {
        groups[item.side].push(item);
    });

    const result = [];

    Object.entries(groups).forEach(([side, items]) => {
        if (!items.length) return;

        const horizontal =
            side === "top" || side === "bottom";

        items.sort((a, b) => {
            return horizontal
                ? a.x - b.x
                : a.y - b.y;
        });

        const band = getSideRect(side, focus);

        const total = items.reduce(
            (sum, item) => sum + (
                horizontal ? item.w : item.h
            ),
            0
        );

        let offset = 0;

        items.forEach((item, index) => {
            const originalSize = horizontal
                ? item.w
                : item.h;

            const segment = index === items.length - 1
                ? 1 - offset
                : originalSize / total;

            if (horizontal) {
                result.push({
                    box: item.box,
                    x: band.x + band.w * offset,
                    y: band.y,
                    w: band.w * segment,
                    h: band.h
                });
            } else {
                result.push({
                    box: item.box,
                    x: band.x,
                    y: band.y + band.h * offset,
                    w: band.w,
                    h: band.h * segment
                });
            }

            offset += segment;
        });
    });

    return result;
}

function renderfocus(animate = true) {
    if (!focusedbox) return;

    clearTimeout(focusTimer);

    const focus = getFocusRect();

    const others = assignSides(
        normallayout
            .filter(item => item.box !== focusedbox)
            .map(item => ({ ...item }))
    );

    const focusitem = {
        box: focusedbox,
        ...focus
    };

    boxes.forEach(box => {
        box.classList.remove("focused", "squished");
    });

    focusedbox.classList.add("focused");

    const expandedLayout = getExpandedLayout(
        others,
        focus
    );

    if (!animate) {
        expandedLayout.forEach(item => {
            item.box.classList.add("squished");
            setrect(item.box, item);
        });

        setrect(focusedbox, focusitem);
        return;
    }

    const firstStage = others.map(item => ({
        box: item.box,
        ...getFirstStage(item, focus)
    }));

    firstStage.forEach(item => {
        item.box.classList.add("squished");
        setrect(item.box, item);
    });

    setrect(focusedbox, focusitem);

    focusTimer = setTimeout(() => {
        if (!focusedbox) return;

        expandedLayout.forEach(item => {
            setrect(item.box, item);
        });
    }, stageDelay);
}

function closefocus() {
    clearTimeout(focusTimer);

    focusedbox = null;

    boxes.forEach(box => {
        box.classList.remove("focused", "squished");
    });

    normallayout.forEach(item => {
        setrect(item.box, item);
    });
}

boxes.forEach(box => {
    box.addEventListener("click", event => {
        if (
            event.target.closest(
                "a, button, input, video"
            )
        ) {
            return;
        }

        if (focusedbox === box) return;

        focusedbox = box;
        renderfocus();
    });
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && focusedbox) {
        closefocus();
    }
});

arrange();

window.addEventListener("resize", arrange);