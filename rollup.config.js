import path from 'node:path'
import commonjs from '@rollup/plugin-commonjs'
import { nodeResolve } from '@rollup/plugin-node-resolve'
import terser from '@rollup/plugin-terser'
import typescript from '@rollup/plugin-typescript'
import { defineConfig } from 'rollup'
import dts from 'rollup-plugin-dts'

const external = id => {
  const normalizedId = id.replace(/\\/g, '/')
  const isSourceId = normalizedId.startsWith('src/') || normalizedId.includes('/src/')

  return (
    !normalizedId.startsWith('\0') &&
    !normalizedId.startsWith('.') &&
    !path.isAbsolute(id) &&
    !isSourceId
  )
}

export default defineConfig([
  // ESM and CJS builds
  {
    input: 'src/index.ts',
    external,
    output: [
      {
        file: 'dist/index.esm.js',
        format: 'esm',
        sourcemap: true,
      },
      {
        file: 'dist/index.cjs',
        format: 'cjs',
        sourcemap: true,
        exports: 'auto',
      },
    ],
    plugins: [
      nodeResolve({
        preferBuiltins: true,
      }),
      commonjs(),
      typescript({
        tsconfig: './tsconfig.build.json',
        declaration: false,
        declarationMap: false,
      }),
    ],
  },
  // Minified ESM build
  {
    input: 'src/index.ts',
    external,
    output: {
      file: 'dist/index.esm.min.js',
      format: 'esm',
      sourcemap: true,
    },
    plugins: [
      nodeResolve({
        preferBuiltins: true,
      }),
      commonjs(),
      typescript({
        tsconfig: './tsconfig.build.json',
        declaration: false,
        declarationMap: false,
      }),
      terser({
        compress: {
          pure_getters: true,
          unsafe: true,
          unsafe_comps: true,
        },
        mangle: {
          properties: {
            regex: /^_/,
          },
        },
      }),
    ],
  },
  // Type definitions
  {
    input: 'src/index.ts',
    external,
    output: [
      {
        file: 'dist/index.d.ts',
        format: 'esm',
      },
      {
        file: 'dist/index.d.cts',
        format: 'esm',
      },
    ],
    plugins: [
      dts({
        tsconfig: './tsconfig.build.json',
      }),
    ],
  },
])
