import { createHash } from 'node:crypto'

import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary'

import { AppError } from '../config/errors.js'
import { env } from '../env.js'

const MAX_IMAGE_DIMENSION = 1024

function configureCloudinary(): void {
  if (!env.cloudinaryCloudName || !env.cloudinaryApiKey || !env.cloudinaryApiSecret) {
    throw AppError.internal('Cloudinary is not configured')
  }

  cloudinary.config({
    cloud_name: env.cloudinaryCloudName,
    api_key: env.cloudinaryApiKey,
    api_secret: env.cloudinaryApiSecret,
    secure: true,
  })
}

function avatarPublicId(userId: string): string {
  const digest = createHash('sha256').update(userId).digest('hex').slice(0, 32)
  return `${env.cloudinaryFolder}/avatar_${digest}`
}

export async function uploadProfileImage(userId: string, image: Buffer): Promise<string> {
  configureCloudinary()

  const result = await new Promise<UploadApiResponse>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        public_id: avatarPublicId(userId),
        resource_type: 'image',
        overwrite: true,
        invalidate: true,
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'],
        transformation: [
          {
            width: MAX_IMAGE_DIMENSION,
            height: MAX_IMAGE_DIMENSION,
            crop: 'limit',
            quality: 'auto',
            fetch_format: 'auto',
          },
        ],
      },
      (error, uploaded) => {
        if (error) {
          reject(error)
          return
        }
        if (!uploaded?.secure_url) {
          reject(new Error('Cloudinary returned no secure URL'))
          return
        }
        resolve(uploaded)
      }
    )
    stream.end(image)
  })

  return result.secure_url
}

export async function deleteProfileImage(userId: string): Promise<void> {
  configureCloudinary()
  const result = await cloudinary.uploader.destroy(avatarPublicId(userId), {
    resource_type: 'image',
    invalidate: true,
  })
  if (result.result !== 'ok' && result.result !== 'not found') {
    throw AppError.internal('Cloudinary could not delete the profile image')
  }
}
