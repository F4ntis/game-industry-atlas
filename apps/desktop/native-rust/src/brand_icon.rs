use std::cmp::{max, min};

const BACKGROUND: [u8; 4] = [9, 9, 11, 255];
const BORDER: [u8; 4] = [39, 39, 42, 255];
const WHITE: [u8; 4] = [244, 244, 245, 255];
const MUTED: [u8; 4] = [161, 161, 170, 255];
const RED: [u8; 4] = [239, 68, 68, 255];

fn set_pixel(pixels: &mut [u8], size: u32, x: i32, y: i32, color: [u8; 4]) {
    if x < 0 || y < 0 || x >= size as i32 || y >= size as i32 {
        return;
    }
    let index = ((y as u32 * size + x as u32) * 4) as usize;
    pixels[index..index + 4].copy_from_slice(&color);
}

#[derive(Clone, Copy)]
struct RoundedRect {
    left: f32,
    top: f32,
    right: f32,
    bottom: f32,
    radius: f32,
}

fn inside_round_rect(x: f32, y: f32, rect: RoundedRect) -> bool {
    if x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom {
        return false;
    }
    let center_x = x.clamp(rect.left + rect.radius, rect.right - rect.radius);
    let center_y = y.clamp(rect.top + rect.radius, rect.bottom - rect.radius);
    let dx = x - center_x;
    let dy = y - center_y;
    dx * dx + dy * dy <= rect.radius * rect.radius
}

fn fill_round_rect(pixels: &mut [u8], size: u32, rect: RoundedRect, color: [u8; 4]) {
    for y in max(0, rect.top.floor() as i32)..min(size as i32, rect.bottom.ceil() as i32) {
        for x in max(0, rect.left.floor() as i32)..min(size as i32, rect.right.ceil() as i32) {
            if inside_round_rect(x as f32 + 0.5, y as f32 + 0.5, rect) {
                set_pixel(pixels, size, x, y, color);
            }
        }
    }
}

fn draw_line(
    pixels: &mut [u8],
    size: u32,
    from: (f32, f32),
    to: (f32, f32),
    stroke: f32,
    color: [u8; 4],
) {
    let half = stroke * 0.5;
    let min_x = (from.0.min(to.0) - half - 1.0).floor() as i32;
    let max_x = (from.0.max(to.0) + half + 1.0).ceil() as i32;
    let min_y = (from.1.min(to.1) - half - 1.0).floor() as i32;
    let max_y = (from.1.max(to.1) + half + 1.0).ceil() as i32;
    let dx = to.0 - from.0;
    let dy = to.1 - from.1;
    let length_squared = dx * dx + dy * dy;

    for y in max(0, min_y)..min(size as i32, max_y) {
        for x in max(0, min_x)..min(size as i32, max_x) {
            let px = x as f32 + 0.5;
            let py = y as f32 + 0.5;
            let projection = if length_squared <= f32::EPSILON {
                0.0
            } else {
                (((px - from.0) * dx + (py - from.1) * dy) / length_squared).clamp(0.0, 1.0)
            };
            let closest_x = from.0 + projection * dx;
            let closest_y = from.1 + projection * dy;
            let distance_squared = (px - closest_x).powi(2) + (py - closest_y).powi(2);
            if distance_squared <= half * half {
                set_pixel(pixels, size, x, y, color);
            }
        }
    }
}

fn fill_circle(pixels: &mut [u8], size: u32, center: (f32, f32), radius: f32, color: [u8; 4]) {
    let radius_squared = radius * radius;
    let left = max(0, (center.0 - radius).floor() as i32);
    let right = min(size as i32, (center.0 + radius).ceil() as i32);
    let top = max(0, (center.1 - radius).floor() as i32);
    let bottom = min(size as i32, (center.1 + radius).ceil() as i32);

    for y in top..bottom {
        for x in left..right {
            let dx = x as f32 + 0.5 - center.0;
            let dy = y as f32 + 0.5 - center.1;
            if dx * dx + dy * dy <= radius_squared {
                set_pixel(pixels, size, x, y, color);
            }
        }
    }
}

fn point_in_triangle(point: (f32, f32), a: (f32, f32), b: (f32, f32), c: (f32, f32)) -> bool {
    let cross = |p1: (f32, f32), p2: (f32, f32), p3: (f32, f32)| {
        (p2.0 - p1.0) * (p3.1 - p1.1) - (p2.1 - p1.1) * (p3.0 - p1.0)
    };
    let d1 = cross(a, b, point);
    let d2 = cross(b, c, point);
    let d3 = cross(c, a, point);
    !((d1 < 0.0 || d2 < 0.0 || d3 < 0.0) && (d1 > 0.0 || d2 > 0.0 || d3 > 0.0))
}

fn fill_triangle(
    pixels: &mut [u8],
    size: u32,
    a: (f32, f32),
    b: (f32, f32),
    c: (f32, f32),
    color: [u8; 4],
) {
    let left = max(0, a.0.min(b.0).min(c.0).floor() as i32);
    let right = min(size as i32, a.0.max(b.0).max(c.0).ceil() as i32);
    let top = max(0, a.1.min(b.1).min(c.1).floor() as i32);
    let bottom = min(size as i32, a.1.max(b.1).max(c.1).ceil() as i32);

    for y in top..bottom {
        for x in left..right {
            if point_in_triangle((x as f32 + 0.5, y as f32 + 0.5), a, b, c) {
                set_pixel(pixels, size, x, y, color);
            }
        }
    }
}

pub fn render_rgba(size: u32) -> Vec<u8> {
    assert!(
        (16..=512).contains(&size),
        "icon size must be between 16 and 512 pixels"
    );
    let scale = size as f32 / 256.0;
    let scaled = |value: f32| value * scale;
    let mut pixels = vec![0_u8; (size * size * 4) as usize];

    fill_round_rect(
        &mut pixels,
        size,
        RoundedRect {
            left: scaled(0.0),
            top: scaled(0.0),
            right: scaled(256.0),
            bottom: scaled(256.0),
            radius: scaled(52.0),
        },
        BACKGROUND,
    );

    for y in 0..size {
        for x in 0..size {
            let px = x as f32 + 0.5;
            let py = y as f32 + 0.5;
            if inside_round_rect(
                px,
                py,
                RoundedRect {
                    left: scaled(16.0),
                    top: scaled(16.0),
                    right: scaled(240.0),
                    bottom: scaled(240.0),
                    radius: scaled(41.0),
                },
            ) && !inside_round_rect(
                px,
                py,
                RoundedRect {
                    left: scaled(20.0),
                    top: scaled(20.0),
                    right: scaled(236.0),
                    bottom: scaled(236.0),
                    radius: scaled(37.0),
                },
            ) {
                set_pixel(&mut pixels, size, x as i32, y as i32, BORDER);
            }
        }
    }

    let map = [
        (52.0, 73.0),
        (111.0, 52.0),
        (158.0, 72.0),
        (204.0, 55.0),
        (204.0, 156.0),
        (158.0, 174.0),
        (111.0, 153.0),
        (52.0, 174.0),
        (52.0, 73.0),
    ];
    for pair in map.windows(2) {
        draw_line(
            &mut pixels,
            size,
            (scaled(pair[0].0), scaled(pair[0].1)),
            (scaled(pair[1].0), scaled(pair[1].1)),
            scaled(9.0),
            WHITE,
        );
    }

    draw_line(
        &mut pixels,
        size,
        (scaled(111.0), scaled(52.0)),
        (scaled(111.0), scaled(153.0)),
        scaled(7.0),
        MUTED,
    );
    draw_line(
        &mut pixels,
        size,
        (scaled(158.0), scaled(72.0)),
        (scaled(158.0), scaled(174.0)),
        scaled(7.0),
        MUTED,
    );

    fill_triangle(
        &mut pixels,
        size,
        (scaled(130.0), scaled(92.0)),
        (scaled(186.0), scaled(92.0)),
        (scaled(158.0), scaled(143.0)),
        RED,
    );
    fill_circle(
        &mut pixels,
        size,
        (scaled(158.0), scaled(92.0)),
        scaled(28.0),
        RED,
    );
    fill_circle(
        &mut pixels,
        size,
        (scaled(158.0), scaled(92.0)),
        scaled(9.0),
        BACKGROUND,
    );

    pixels
}

// Used by build.rs to embed the Windows PE icon; the app binary only needs render_rgba.
#[allow(dead_code)]
pub fn encode_ico() -> Vec<u8> {
    const SIZES: [u32; 7] = [16, 24, 32, 48, 64, 128, 256];
    let images = SIZES
        .into_iter()
        .map(|size| (size, encode_dib(size, &render_rgba(size))))
        .collect::<Vec<_>>();

    let header_size = 6 + images.len() * 16;
    let image_bytes = images.iter().map(|(_, bytes)| bytes.len()).sum::<usize>();
    let mut ico = Vec::with_capacity(header_size + image_bytes);
    ico.extend_from_slice(&0_u16.to_le_bytes());
    ico.extend_from_slice(&1_u16.to_le_bytes());
    ico.extend_from_slice(&(images.len() as u16).to_le_bytes());

    let mut image_offset = header_size as u32;
    for (size, bytes) in &images {
        ico.push(if *size == 256 { 0 } else { *size as u8 });
        ico.push(if *size == 256 { 0 } else { *size as u8 });
        ico.push(0);
        ico.push(0);
        ico.extend_from_slice(&1_u16.to_le_bytes());
        ico.extend_from_slice(&32_u16.to_le_bytes());
        ico.extend_from_slice(&(bytes.len() as u32).to_le_bytes());
        ico.extend_from_slice(&image_offset.to_le_bytes());
        image_offset += bytes.len() as u32;
    }

    for (_, bytes) in images {
        ico.extend_from_slice(&bytes);
    }
    ico
}

// Part of the build-script ICO encoder, not called by the running app.
#[allow(dead_code)]
fn encode_dib(size: u32, rgba: &[u8]) -> Vec<u8> {
    let row_bytes = size as usize * 4;
    let mask_row_bytes = size.div_ceil(32) as usize * 4;
    let xor_bytes = row_bytes * size as usize;
    let mask_bytes = mask_row_bytes * size as usize;
    let mut dib = Vec::with_capacity(40 + xor_bytes + mask_bytes);

    dib.extend_from_slice(&40_u32.to_le_bytes());
    dib.extend_from_slice(&(size as i32).to_le_bytes());
    dib.extend_from_slice(&((size * 2) as i32).to_le_bytes());
    dib.extend_from_slice(&1_u16.to_le_bytes());
    dib.extend_from_slice(&32_u16.to_le_bytes());
    dib.extend_from_slice(&0_u32.to_le_bytes());
    dib.extend_from_slice(&(xor_bytes as u32).to_le_bytes());
    dib.extend_from_slice(&0_i32.to_le_bytes());
    dib.extend_from_slice(&0_i32.to_le_bytes());
    dib.extend_from_slice(&0_u32.to_le_bytes());
    dib.extend_from_slice(&0_u32.to_le_bytes());

    for y in (0..size).rev() {
        for x in 0..size {
            let index = ((y * size + x) * 4) as usize;
            dib.extend_from_slice(&[
                rgba[index + 2],
                rgba[index + 1],
                rgba[index],
                rgba[index + 3],
            ]);
        }
    }

    let mut mask = vec![0_u8; mask_bytes];
    for y in (0..size).rev() {
        for x in 0..size {
            let index = ((y * size + x) * 4 + 3) as usize;
            if rgba[index] == 0 {
                let row = (size - 1 - y) as usize * mask_row_bytes;
                let byte = row + x as usize / 8;
                mask[byte] |= 1 << (7 - x % 8);
            }
        }
    }
    dib.extend_from_slice(&mask);
    dib
}

#[cfg(test)]
mod tests {
    use super::{encode_ico, render_rgba};

    #[test]
    fn native_brand_icon_has_transparent_corners_and_opaque_center() {
        let rgba = render_rgba(256);
        assert_eq!(rgba.len(), 256 * 256 * 4);
        assert_eq!(&rgba[0..4], &[0, 0, 0, 0]);

        let center = ((128 * 256 + 128) * 4) as usize;
        assert_eq!(&rgba[center..center + 4], &[9, 9, 11, 255]);

        let (pixels, remainder) = rgba.as_chunks::<4>();
        assert!(
            remainder.is_empty(),
            "RGBA data must contain complete pixels"
        );
        let red_pixels = pixels
            .iter()
            .filter(|pixel| pixel[0] == 239 && pixel[1] == 68 && pixel[2] == 68)
            .count();
        assert!(
            red_pixels > 300,
            "the map pin must be visible at native size"
        );
    }

    #[test]
    fn native_windows_icon_contains_all_expected_sizes_and_valid_offsets() {
        let ico = encode_ico();
        assert_eq!(u16::from_le_bytes([ico[0], ico[1]]), 0);
        assert_eq!(u16::from_le_bytes([ico[2], ico[3]]), 1);
        assert_eq!(u16::from_le_bytes([ico[4], ico[5]]), 7);

        let mut sizes = Vec::new();
        for index in 0..7 {
            let offset = 6 + index * 16;
            let width = if ico[offset] == 0 {
                256
            } else {
                ico[offset] as u32
            };
            let height = if ico[offset + 1] == 0 {
                256
            } else {
                ico[offset + 1] as u32
            };
            assert_eq!(width, height);
            let image_size = u32::from_le_bytes(
                ico[offset + 8..offset + 12]
                    .try_into()
                    .expect("ICO size field"),
            ) as usize;
            let image_offset = u32::from_le_bytes(
                ico[offset + 12..offset + 16]
                    .try_into()
                    .expect("ICO offset field"),
            ) as usize;
            assert!(image_size > 40);
            assert!(image_offset >= 6 + 7 * 16);
            assert!(image_offset + image_size <= ico.len());
            sizes.push(width);
        }
        assert_eq!(sizes, vec![16, 24, 32, 48, 64, 128, 256]);
    }
}
