use std::io::Cursor;

const SOURCE_APP_ICON_PNG: &[u8] = include_bytes!("../../ui/app-icon.png");
const SOURCE_APP_ICON_SIZE: u32 = 128;

fn decode_source_rgba() -> Vec<u8> {
    let mut decoder = png::Decoder::new(Cursor::new(SOURCE_APP_ICON_PNG));
    decoder.set_transformations(png::Transformations::EXPAND);
    let mut reader = decoder
        .read_info()
        .expect("the supplied desktop app PNG must be readable");
    let output_buffer_size = reader
        .output_buffer_size()
        .expect("the supplied desktop app PNG must have a bounded output size");
    let mut buffer = vec![0; output_buffer_size];
    let info = reader
        .next_frame(&mut buffer)
        .expect("the supplied desktop app PNG must decode");

    assert_eq!(
        (info.width, info.height),
        (SOURCE_APP_ICON_SIZE, SOURCE_APP_ICON_SIZE),
        "the supplied desktop app icon must remain 128x128 pixels"
    );
    assert_eq!(
        info.color_type,
        png::ColorType::Rgba,
        "the supplied desktop app icon must preserve transparency"
    );
    assert_eq!(info.bit_depth, png::BitDepth::Eight);
    buffer.truncate(info.buffer_size());
    buffer
}

pub fn render_rgba(size: u32) -> Vec<u8> {
    assert!(
        (16..=512).contains(&size),
        "icon size must be between 16 and 512 pixels"
    );
    let source = decode_source_rgba();
    if size == SOURCE_APP_ICON_SIZE {
        return source;
    }

    let mut pixels = vec![0_u8; (size * size * 4) as usize];
    if size > SOURCE_APP_ICON_SIZE {
        for y in 0..size {
            let source_y = y * SOURCE_APP_ICON_SIZE / size;
            for x in 0..size {
                let source_x = x * SOURCE_APP_ICON_SIZE / size;
                let source_index = ((source_y * SOURCE_APP_ICON_SIZE + source_x) * 4) as usize;
                let target_index = ((y * size + x) * 4) as usize;
                pixels[target_index..target_index + 4]
                    .copy_from_slice(&source[source_index..source_index + 4]);
            }
        }
        return pixels;
    }

    // Area filtering preserves thin strokes and transparent edges at small icon sizes.
    let scale = f64::from(SOURCE_APP_ICON_SIZE) / f64::from(size);
    for y in 0..size {
        let top = f64::from(y) * scale;
        let bottom = f64::from(y + 1) * scale;
        for x in 0..size {
            let left = f64::from(x) * scale;
            let right = f64::from(x + 1) * scale;
            let mut total_weight = 0.0_f64;
            let mut alpha_weight = 0.0_f64;
            let mut channels = [0.0_f64; 3];

            for source_y in top.floor() as u32..bottom.ceil() as u32 {
                let weight_y =
                    (bottom.min(f64::from(source_y + 1)) - top.max(f64::from(source_y))).max(0.0);
                for source_x in left.floor() as u32..right.ceil() as u32 {
                    let weight_x = (right.min(f64::from(source_x + 1))
                        - left.max(f64::from(source_x)))
                    .max(0.0);
                    let weight = weight_x * weight_y;
                    if weight == 0.0 {
                        continue;
                    }
                    let source_index = ((source_y * SOURCE_APP_ICON_SIZE + source_x) * 4) as usize;
                    let alpha = f64::from(source[source_index + 3]) / 255.0;
                    total_weight += weight;
                    alpha_weight += alpha * weight;
                    for channel in 0..3 {
                        channels[channel] +=
                            f64::from(source[source_index + channel]) * alpha * weight;
                    }
                }
            }

            let target_index = ((y * size + x) * 4) as usize;
            if total_weight > 0.0 {
                let alpha = alpha_weight / total_weight;
                pixels[target_index + 3] = (alpha * 255.0).round() as u8;
                if alpha_weight > 0.0 {
                    for channel in 0..3 {
                        pixels[target_index + channel] =
                            (channels[channel] / alpha_weight).round() as u8;
                    }
                }
            }
        }
    }

    pixels
}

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
                mask[row + x as usize / 8] |= 1 << (7 - x % 8);
            }
        }
    }
    dib.extend_from_slice(&mask);
    dib
}

#[cfg(test)]
mod tests {
    use super::{decode_source_rgba, encode_ico, render_rgba};

    #[test]
    fn native_brand_icon_uses_the_supplied_128_pixel_image_and_transparency() {
        let source = decode_source_rgba();
        assert_eq!(source.len(), 128 * 128 * 4);
        let (source_pixels, source_remainder) = source.as_chunks::<4>();
        assert!(source_remainder.is_empty());
        assert!(source_pixels.iter().any(|pixel| pixel[3] == 0));
        assert!(source_pixels.iter().any(|pixel| pixel[3] > 250));
        assert_eq!(render_rgba(128), source);

        let small = render_rgba(16);
        assert_eq!(small.len(), 16 * 16 * 4);
        let (small_pixels, small_remainder) = small.as_chunks::<4>();
        assert!(small_remainder.is_empty());
        assert!(small_pixels.iter().any(|pixel| pixel[3] > 0));
        assert!(small_pixels.iter().any(|pixel| pixel[3] == 0));

        let large = render_rgba(256);
        assert_eq!(large.len(), 256 * 256 * 4);
        assert_eq!(&large[0..4], &source[0..4]);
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
