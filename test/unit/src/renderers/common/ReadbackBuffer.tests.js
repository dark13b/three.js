import { ReadbackBuffer, RendererUtils, RenderTarget } from 'three/webgpu';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'ReadbackBuffer', () => {

		for ( const backend of [ 'webgpu', 'webgl' ] ) {

			QUnit.test( `readRenderTargetPixelsAsync (${ backend })`, async ( assert ) => {

				const renderer = await getSharedRenderer( backend );

				if ( renderer === null || ( backend === 'webgpu' && ! renderer.backend.isWebGPUBackend ) ) {

					assert.ok( true, `SKIPPED: ${ backend } is not available.` );
					return;

				}

				const state = RendererUtils.saveRendererState( renderer );
				const renderTarget = new RenderTarget( 64, 2 );
				const target = new ReadbackBuffer( 1024 );
				const smallTarget = new ReadbackBuffer( backend === 'webgpu' ? 511 : 23 );
				const read = ( width, destination, height = 2 ) => renderer.readRenderTargetPixelsAsync( renderTarget, 0, 0, width, height, 0, 0, destination );

				try {

					renderer.setRenderTarget( renderTarget );
					renderer.setClearColor( 0xff0000 );
					renderer.clear();

					const red = new Uint8Array( 64 * 2 * 4 );
					for ( let i = 0; i < red.length; i += 4 ) red.set( [ 255, 0, 0, 255 ], i );

					const pixels = await read( 3 );
					assert.true( pixels instanceof Uint8Array );
					assert.deepEqual( pixels, red.subarray( 0, 24 ) );

					const view = new Uint8Array( 32 ).subarray( 4, 28 );
					assert.strictEqual( await read( 3, view ), view );
					assert.deepEqual( view, pixels );
					await assert.rejects( read( 3, view.subarray( 1 ) ), RangeError );
					await assert.rejects( read( 3, smallTarget ), /too small/ );
					assert.strictEqual( renderer.info.memory.readbackBuffers, 0 );

					assert.strictEqual( await read( 64, target ), target );
					assert.deepEqual( new Uint8Array( target.buffer ), red );
					assert.strictEqual( renderer.info.memory.readbackBuffers, 1 );
					await assert.rejects( read( 3, target ), /must be released/ );

					const buffer = renderer.backend.get( target ).readBufferGPU;

					target.release();
					assert.strictEqual( target.buffer, null );
					renderer.setClearColor( 0x00ff00 );
					renderer.clear();

					assert.strictEqual( await read( 3, target ), target );
					assert.deepEqual( new Uint8Array( target.buffer ), new Uint8Array( [
						0, 255, 0, 255, 0, 255, 0, 255, 0, 255, 0, 255,
						0, 255, 0, 255, 0, 255, 0, 255, 0, 255, 0, 255
					] ) );
					assert.strictEqual( renderer.backend.get( target ).readBufferGPU, buffer );
					assert.strictEqual( renderer.info.memory.readbackBuffers, 1 );

					target.release();
					await read( 1, target, 1 );
					assert.deepEqual( new Uint8Array( target.buffer ), new Uint8Array( [ 0, 255, 0, 255 ] ) );

					assert.strictEqual( await read( 1, smallTarget, 1 ), smallTarget );
					assert.deepEqual( new Uint8Array( smallTarget.buffer ), new Uint8Array( [ 0, 255, 0, 255 ] ) );
					smallTarget.release();

					const pending = read( 1, smallTarget, 1 );
					smallTarget.dispose();
					await assert.rejects( pending );
					assert.strictEqual( smallTarget.buffer, null );

				} finally {

					target.dispose();
					smallTarget.dispose();
					renderTarget.dispose();
					RendererUtils.restoreRendererState( renderer, state );

				}

				assert.strictEqual( target.buffer, null );
				assert.false( renderer.backend.has( target ) );
				assert.strictEqual( renderer.info.memory.readbackBuffers, 0 );

			} );

		}

	} );

} );
