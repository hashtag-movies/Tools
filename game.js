// ==== Global constants ====
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const HUD = {
    health: document.getElementById('health'),
    money: document.getElementById('money'),
    weapon: document.getElementById('weapon'),
    ammo: document.getElementById('ammo'),
    vehicle: document.getElementById('vehicle'),
    message: document.getElementById('message')
};

const TILE_SIZE = 64;
const MAP_WIDTH = 20;
const MAP_HEIGHT = 12;

// Simple map: 0 = road, 1 = building
const map = [
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
];

// ==== Game objects ====
class Entity {
    constructor(x, y, w, h, color) {
        this.x = x; this.y = y;
        this.w = w; this.h = h;
        this.vx = 0; this.vy = 0;
        this.color = color;
        this.speed = 2;
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        // Keep inside map bounds
        this.x = Math.max(0, Math.min(this.x, MAP_WIDTH * TILE_SIZE - this.w));
        this.y = Math.max(0, Math.min(this.y, MAP_HEIGHT * TILE_SIZE - this.h));
    }
    draw() {
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, this.w, this.h);
    }
    collides(other) {
        return !(this.x + this.w < other.x ||
                 this.x > other.x + other.w ||
                 this.y + this.h < other.y ||
                 this.y > other.y + other.h);
    }
}

// Player can be on foot or in a vehicle
class Player extends Entity {
    constructor() {
        super(2 * TILE_SIZE, 2 * TILE_SIZE, 30, 30, '#0f0');
        this.onFootSpeed = 2;
        this.vehicleSpeed = 4;
        this.inVehicle = null; // reference to Vehicle object
        this.health = 100;
        this.money = 0;
        this.weapon = 'Pistol';
        this.ammo = Infinity;
    }
    get speed() {
        return this.inVehicle ? this.vehicleSpeed : this.onFootSpeed;
    }
    update() {
        super.update();
        // If inside vehicle, sync position
        if (this.inVehicle) {
            this.x = this.inVehicle.x + (this.inVehicle.w - this.w) / 2;
            this.y = this.inVehicle.y + (this.inVehicle.h - this.h) / 2;
        }
    }
    draw() {
        if (!this.inVehicle) super.draw();
    }
}

// Simple car vehicle
class Vehicle extends Entity {
    constructor(x, y) {
        super(x, y, 50, 30, '#ff0');
        this.driver = null;
    }
    update() {
        super.update();
        if (this.driver) {
            // driver controls vehicle speed
            this.vx = this.driver.vx;
            this.vy = this.driver.vy;
        }
    }
}

// Simple police car that chases player
class Police extends Vehicle {
    constructor(x, y) {
        super(x, y);
        this.color = '#f00';
        this.speed = 2.5;
    }
    chase(target) {
        const dx = target.x - this.x;
        const dy = target.y - this.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0) {
            this.vx = (dx / dist) * this.speed;
            this.vy = (dy / dist) * this.speed;
        }
    }
}

// Bullets
class Bullet extends Entity {
    constructor(x, y, dirX, dirY) {
        super(x, y, 6, 6, '#ff0');
        this.speed = 6;
        this.vx = dirX * this.speed;
        this.vy = dirY * this.speed;
        this.life = 120; // frames
    }
    update() {
        super.update();
        this.life--;
    }
}

// ==== Game state ====
const player = new Player();
const vehicle = new Vehicle(8 * TILE_SIZE, 8 * TILE_SIZE);
const police = new Police(15 * TILE_SIZE, 2 * TILE_SIZE);
const bullets = [];

// Input handling
const keys = {};
window.addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; });
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

function handleInput() {
    // Movement vectors
    let dx = 0, dy = 0;
    if (keys['w'] || keys['arrowup']) dy -= 1;
    if (keys['s'] || keys['arrowdown']) dy += 1;
    if (keys['a'] || keys['arrowleft']) dx -= 1;
    if (keys['d'] || keys['arrowright']) dx += 1;

    // Normalize diagonal movement
    if (dx !== 0 && dy !== 0) {
        const norm = Math.sqrt(2) / 2;
        dx *= norm; dy *= norm;
    }

    // Apply to player or vehicle
    if (player.inVehicle) {
        player.inVehicle.vx = dx * player.speed;
        player.inVehicle.vy = dy * player.speed;
    } else {
        player.vx = dx * player.speed;
        player.vy = dy * player.speed;
    }

    // Enter / exit vehicle
    if (keys['enter']) {
        if (!player.inVehicle && player.collides(vehicle)) {
            player.inVehicle = vehicle;
            vehicle.driver = player;
            HUD.vehicle.textContent = 'Car';
        } else if (player.inVehicle) {
            player.inVehicle.driver = null;
            player.inVehicle = null;
            HUD.vehicle.textContent = 'On foot';
        }
        keys['enter'] = false; // debounce
    }

    // Shooting
    if (keys[' ']) {
        // Fire a bullet in the direction player is facing (simple: last movement direction)
        const dirX = dx !== 0 ? dx : (player.lastDirX || 0);
        const dirY = dy !== 0 ? dy : (player.lastDirY || 0);
        if (dirX !== 0 || dirY !== 0) {
            const bx = player.x + player.w/2;
            const by = player.y + player.h/2;
            bullets.push(new Bullet(bx, by, dirX, dirY));
        }
        keys[' '] = false; // debounce
    }

    // Remember last direction for shooting when standing still
    if (dx !== 0 || dy !== 0) {
        player.lastDirX = dx;
        player.lastDirY = dy;
    }
}

// ==== Rendering helpers ====
function drawMap() {
    for (let y = 0; y < MAP_HEIGHT; y++) {
        for (let x = 0; x < MAP_WIDTH; x++) {
            const tile = map[y][x];
            ctx.fillStyle = tile === 1 ? '#444' : '#666';
            ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        }
    }
}

// ==== Game loop ====
function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function update() {
    handleInput();

    player.update();
    vehicle.update();
    police.chase(player.inVehicle ? player.inVehicle : player);
    police.update();

    // Update bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.update();
        // Remove if out of life or off‑screen
        if (b.life <= 0 ||
            b.x < 0 || b.x > MAP_WIDTH * TILE_SIZE ||
            b.y < 0 || b.y > MAP_HEIGHT * TILE_SIZE) {
            bullets.splice(i, 1);
            continue;
        }
        // Collision with police
        if (b.collides(police)) {
            HUD.message.textContent = 'Police disabled!';
            police.x = -100; // hide
            bullets.splice(i, 1);
        }
    }

    // Simple police catch logic
    const target = player.inVehicle ? player.inVehicle : player;
    if (police.collides(target)) {
        player.health -= 0.5;
        if (player.health < 0) player.health = 0;
    }

    // Update HUD
    HUD.health.textContent = Math.round(player.health);
    HUD.money.textContent = player.money;
    HUD.weapon.textContent = player.weapon;
    HUD.ammo.textContent = player.ammo === Infinity ? '∞' : player.ammo;
}

function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Translate so that player stays roughly centered
    const camX = Math.min(Math.max(player.x + player.w/2 - canvas.width/2, 0), MAP_WIDTH * TILE_SIZE - canvas.width);
    const camY = Math.min(Math.max(player.y + player.h/2 - canvas.height/2, 0), MAP_HEIGHT * TILE_SIZE - canvas.height);
    ctx.save();
    ctx.translate(-camX, -camY);

    drawMap();
    vehicle.draw();
    police.draw();
    player.draw();
    bullets.forEach(b => b.draw());

    ctx.restore();
}

function loop() {
    update();
    render();
    requestAnimationFrame(loop);
}
loop();
