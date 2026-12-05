function random(seed:number,min:number,max:number){
    const x = Math.sin(seed * 9301 + 49297) * 233280;
    const random = x - Math.floor(x);
    return Math.floor(random * (max - min + 1)) + min;
}

function  rancolor(seed:number):string{
    return `rgb(${random(seed,0,255)},${random(seed+2,0,255)},${random(seed*1.017,0,255)})`
    return "white"
}
function invertcolor(color: string): string {
    const [r, g, b] = color
        .match(/\d+/g)!
        .map(Number);

    return `rgb(${255 - r}, ${255 - g}, ${255 - b})`;
}
function gen_sector(seed:number,ctx:CanvasRenderingContext2D|null,cnv:HTMLCanvasElement,asc:string){
    const rg1 = random(seed+10,0,3);
    const rg2 = random(seed+213,0,3)
    
    if (ctx){
        ctx.fillStyle = invertcolor(asc);
        if (rg1 == 0){
            ctx.beginPath();
            ctx.arc(cnv.width/2,cnv.height/2, cnv.width/2, 0, Math.PI * 2);
            
            ctx.fill();
        }else if( rg1==1){
            ctx.save()
            ctx.translate(cnv.width / 2, cnv.height / 2);
            ctx.rotate((rg2*45)* (Math.PI / 180))
            
            for (let x=0;x<20;x++){
                const w=cnv.width/10
                const s=x*cnv.width/5-cnv.width
                ctx.fillRect(s,-cnv.height,w,cnv.height*10);
            }
            ctx.restore()
        }else if(rg1==2){
            ctx.save()
            ctx.translate(cnv.width / 2, cnv.height / 2);
            ctx.rotate(rg2*45* (Math.PI / 180))
            ctx.fillRect(-cnv.width/2*Math.sqrt(2),0,cnv.width*2, cnv.height/2*Math.sqrt(2))
            ctx.restore()
        }else if (rg1 == 3){
            ctx.beginPath();
            ctx.arc(cnv.width/2,cnv.height/2, cnv.width/2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle=asc
            ctx.beginPath();
            ctx.arc(cnv.width/2,cnv.height/2, (cnv.width/(3-1.1/(rg2+1))), 0, Math.PI * 2);
            ctx.fill();
        }
    }
}
export function graphicUglor(seed:number,sx:number,sy:number){
    const cnv:HTMLCanvasElement = document.createElement("canvas");
    cnv.width=sx
    cnv.height=sy
    const may_ctx = cnv.getContext('2d');
    if (!may_ctx){
        throw new Error("couldn't initialize canvas context");
    }
    const ctx:CanvasRenderingContext2D = may_ctx;
    ctx.fillStyle = rancolor(seed);
    ctx.fillRect(0,0,sx,sy)
    // so i think 4 sectors each with its own possible pattern

    // sector 1
    const cnv1 = document.createElement("canvas")
    const ctx1 = cnv1.getContext("2d");
    cnv1.width=cnv.width/2
    cnv1.height=cnv.height/2
    gen_sector(seed+12,ctx1,cnv1,rancolor(seed))
    ctx.drawImage(cnv1,0,0);

    // sector 2
    const cnv2 = document.createElement("canvas")
    const ctx2 = cnv2.getContext("2d");
    cnv2.width=cnv.width/2
    cnv2.height=cnv.height/2
    gen_sector(seed+120,ctx2,cnv2,rancolor(seed))
    ctx.drawImage(cnv2,cnv.width/2,0);

    // sector 3
    const cnv3 = document.createElement("canvas")
    const ctx3 = cnv3.getContext("2d");
    cnv3.width=cnv.width/2
    cnv3.height=cnv.height/2
    gen_sector(seed+752,ctx3,cnv3,rancolor(seed))
    ctx.drawImage(cnv3,0,cnv.height/2);

    // sector 4
    const cnv4 = document.createElement("canvas")
    const ctx4 = cnv4.getContext("2d");
    cnv4.width=cnv.width/2
    cnv4.height=cnv.height/2
    gen_sector(seed+216,ctx4,cnv4,rancolor(seed))
    ctx.drawImage(cnv4,cnv.width/2,cnv.height/2);
    //cleanup
    cnv1.remove()
    cnv2.remove()
    cnv3.remove()
    cnv4.remove()
    let strurl=cnv.toDataURL();
    cnv.remove()
    return strurl;
}
export function graphicMormor(seed:number,sx:number,sy:number){
    const cnv:HTMLCanvasElement = document.createElement("canvas");
    cnv.width=sx;
    cnv.height=sy;

    const may_ctx = cnv.getContext('2d');
    if (!may_ctx){
        throw new Error("couldn't initialize canvas context");
    }

    const ctx = may_ctx;
    const size = 10;
    const half = size / 2;
    const cellW = sx / size;
    const cellH = sy / size;
    const baseColor = rancolor(seed);
    const inverseColor = invertcolor(baseColor);
    const grid:boolean[][] = Array.from(
        {length:size},
        () => Array(size).fill(false)
    );
    for(let y=0;y<half;y++){
        for(let x=0;x<half;x++){
            const alive = random(seed + y*100 + x*17,0,100) < 48;
            grid[y][x] = alive;
            grid[y][size-1-x] = alive;
            grid[size-1-y][x] = alive;
            grid[size-1-y][size-1-x] = alive;
        }
    }
    for(let generation=0;generation<4;generation++){
        const next:boolean[][] = Array.from(
            {length:size},
            () => Array(size).fill(false)
        );

        for(let y=0;y<half;y++){
            for(let x=0;x<half;x++){
                let neighbors = 0;

                for(let dy=-1;dy<=1;dy++){
                    for(let dx=-1;dx<=1;dx++){
                        if(dx===0 && dy===0) continue;

                        const nx=x+dx;
                        const ny=y+dy;

                        if(
                            nx>=0 && nx<size &&
                            ny>=0 && ny<size &&
                            grid[ny][nx]
                        ){
                            neighbors++;
                        }
                    }
                }
                const alive = grid[y][x];
                const value = alive
                    ? neighbors >= 2 && neighbors <= 6
                    : neighbors >= 3 && neighbors <= 5;

                next[y][x] = value;

                next[y][size-1-x] = value;
                next[size-1-y][x] = value;
                next[size-1-y][size-1-x] = value;
            }
        }
        for(let y=0;y<size;y++){
            grid[y] = next[y];
        }
    }
    ctx.fillStyle=baseColor;
    ctx.fillRect(0,0,sx,sy);
    for(let y=0;y<size;y++){
        for(let x=0;x<size;x++){
            if(grid[y][x]){
                ctx.fillStyle=inverseColor;
                ctx.fillRect(
                    x*cellW,
                    y*cellH,
                    Math.ceil(cellW),
                    Math.ceil(cellH)
                );
            }
        }
    }

    const strurl=cnv.toDataURL();
    cnv.remove();

    return strurl;
}