import sharp from 'sharp'

export const jpeg = await sharp({ create: { background: 'green', channels: 3, height: 2, width: 3 } })
    .jpeg()
    .toBuffer()

// The signature still passes the submission handler's file type check.
export const truncatedJpeg = jpeg.subarray(0, 12)
