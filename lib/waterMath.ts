// CPU-side procedural noise math synced perfectly with the OceanLayer SDF shader
// Ported from Oceanara original JS physics

export const OceanState = {
    time: 0,
    offsetX: 0,
    offsetY: 0,
    cameraHeight: 3.0,
    cameraYaw: 0,
    isGodMode: false,
};

export const octave_m = [1.6, 1.2, -1.2, 1.6];

export function calculateFract(x: number): number {
	return x - Math.floor(x);
}

export function calculateMix(x: number, y: number, a: number): number {
	return x * (1.0 - a) + y * a;
}

export function calculateHash(p_x: number, p_y: number): number {
	const h = p_x * 127.1 + p_y * 311.7;
	return calculateFract(Math.sin(h) * 43758.5453123);
}

export function calculateNoise(p_x: number, p_y: number): number {
	const i_x = Math.floor(p_x);
	const i_y = Math.floor(p_y);
	const f_x = calculateFract(p_x);
	const f_y = calculateFract(p_y);

	const u_x = f_x * f_x * (3.0 - 2.0 * f_x);
	const u_y = f_y * f_y * (3.0 - 2.0 * f_y);

	return (
		-1.0 +
		2.0 *
			calculateMix(
				calculateMix(
					calculateHash(i_x + 0.0, i_y + 0.0),
					calculateHash(i_x + 1.0, i_y + 0.0),
					u_x
				),
				calculateMix(
					calculateHash(i_x + 0.0, i_y + 1.0),
					calculateHash(i_x + 1.0, i_y + 1.0),
					u_x
				),
				u_y
			)
	);
}

export function calculateSeaOctave(uv_x: number, uv_y: number, choppy: number): number {
	const n = calculateNoise(uv_x, uv_y);
	const num_x = uv_x + n;
	const num_y = uv_y + n;

	let wv_x = 1.0 - Math.abs(Math.sin(num_x));
	let wv_y = 1.0 - Math.abs(Math.sin(num_y));
	const swv_x = Math.abs(Math.cos(num_x));
	const swv_y = Math.abs(Math.cos(num_y));

	wv_x = calculateMix(wv_x, swv_x, wv_x);
	wv_y = calculateMix(wv_y, swv_y, wv_y);

	return Math.pow(1.0 - Math.pow(wv_x * wv_y, 0.65), choppy);
}

export function calculateMapDetailed(p_x: number, p_z: number, i_time: number): number {
    // These must exactly match the uSea* uniforms in OceanLayer.tsx
	let freq = 0.08; // uSeaFreq
	let amp = 0.8; // uSeaHeight
	let choppy = 1.5; // uSeaChoppy
	let uv_x = p_x * 0.75;
	let uv_y = p_z;

	let d = 0.0;
	let h = 0.0;
	const sea_speed = 0.8; // uSeaSpeed
	const sea_time = 1.0 + i_time * sea_speed;

	const flow_x = sea_time;
	const flow_y = 0.0;

    // Reduced iterations to 3 to match the stylized shader
	for (let i = 0; i < 3; i++) {
		// First octave
		d = calculateSeaOctave(
			(uv_x + flow_x) * freq,
			(uv_y + flow_y) * freq,
			choppy
		);
		// Second octave
		d += calculateSeaOctave(
			(uv_x - flow_x * 0.5) * freq,
			(uv_y - flow_y * 0.5) * freq,
			choppy
		);

		h += d * amp;

		// Matrix multiply uv * octave_m
		const new_uv_x = uv_x * octave_m[0] + uv_y * octave_m[1];
		const new_uv_y = uv_x * octave_m[2] + uv_y * octave_m[3];
		uv_x = new_uv_x;
		uv_y = new_uv_y;

		freq *= 1.9;
		amp *= 0.22;
		choppy = calculateMix(choppy, 1.0, 0.2);
	}

    // uSeaRipples is now 0.0 in the shader, so we skip the ripple math
	return h;
}

// Exact Mathematical Inverse Camera Projection
export function project3DTo2D(p_x: number, p_y: number, p_z: number, width: number, height: number): { x: number, y: number, scale: number } {
    // 1. World Ray Direction
    let dir_world_x = p_x - 0.0;
    let dir_world_y = p_y - 3.0; // uCameraHeight
    let dir_world_z = p_z - 0.0; // uCameraOffset.y
    
    const len = Math.sqrt(dir_world_x * dir_world_x + dir_world_y * dir_world_y + dir_world_z * dir_world_z);
    dir_world_x /= len;
    dir_world_y /= len;
    dir_world_z /= len;
    
    // 2. Inverse Euler Pitch (uCameraRotY = -0.28 -> inverse is +0.28)
    const pitch = 0.28;
    const cosY = Math.cos(pitch);
    const sinY = Math.sin(pitch);
    
    const dir_local_x = dir_world_x;
    const dir_local_y = dir_world_y * cosY - dir_world_z * sinY;
    const dir_local_z = dir_world_y * sinY + dir_world_z * cosY;
    
    // 3. De-project to UV (uZoom = 2.0)
    const uZoom = 2.0;
    // Protect against division by zero or looking backwards
    if (dir_local_z >= 0) {
        return { x: -9999, y: -9999, scale: 0 };
    }
    
    const uv_x = (dir_local_x / dir_local_z) * -uZoom;
    const uv_y = (dir_local_y / dir_local_z) * -uZoom;
    
    // 4. Map to screen CSS pixels
    const aspect = width / height;
    const pixel_x = ((uv_x / aspect) + 1.0) / 2.0 * width;
    const css_bottom = (uv_y + 1.0) / 2.0 * height;
    
    // Scale factor based on depth to make the ship feel physically distant
    const scale = Math.max(0.1, 30.0 / Math.abs(p_z));
    
    return { x: pixel_x, y: css_bottom, scale };
}

export function getWaveNormal(x: number, z: number, time: number): { nx: number, ny: number, nz: number } {
    const eps = 0.05;
    const h = calculateMapDetailed(x, z, time);
    const hx = calculateMapDetailed(x + eps, z, time);
    const hz = calculateMapDetailed(x, z + eps, time);
    
    const nx = hx - h;
    const ny = eps;
    const nz = hz - h;
    
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    return { nx: nx / len, ny: ny / len, nz: nz / len };
}
