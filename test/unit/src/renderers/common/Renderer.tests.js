import {
	BasicShadowMap, BoxGeometry, DataTexture, DirectionalLight, DoubleSide, Mesh,
	MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, PCFShadowMap, PerspectiveCamera, PointLight,
	RendererUtils, RenderTarget, Scene, SpotLight, VSMShadowMap
} from 'three/webgpu';
import { mrt, output, positionLocal, vec4 } from 'three/tsl';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

function shadowTest( name, test ) {

	for ( const backend of [ 'webgpu', 'webgl' ] ) {

		QUnit.test( `compileAsync - ${ name } (${ backend })`, async ( assert ) => {

			const renderer = await getSharedRenderer( backend );

			if ( renderer === null || ( backend === 'webgpu' && ! renderer.backend.isWebGPUBackend ) ) {

				assert.ok( true, `SKIPPED: ${ backend } is not available.` );
				return;

			}

			const state = RendererUtils.saveRendererState( renderer );
			const onNodeBuilderCreated = renderer.debug.onNodeBuilderCreated;
			const shadowMap = { ...renderer.shadowMap };
			const target = new RenderTarget( 16, 16 );
			const scene = new Scene();
			const camera = new PerspectiveCamera();
			camera.position.z = 4;

			const geometry = new BoxGeometry();
			const material = new MeshPhysicalNodeMaterial();
			const caster = new Mesh( geometry, material );
			caster.castShadow = true;

			const receiver = new Mesh( geometry, new MeshStandardNodeMaterial() );
			receiver.receiveShadow = true;

			const calls = [];
			const restore = [];

			function track( object, method ) {

				const original = object[ method ];
				object[ method ] = function ( ...args ) {

					if ( ! method.startsWith( 'createRenderPipeline' ) || renderer.getRenderTarget() !== target ) {

						calls.push( method );

					}

					return original.apply( this, args );

				};

				restore.push( () => object[ method ] = original );

			}

			for ( const method of [ 'beginRender', 'finishRender', 'clear' ] ) track( renderer.backend, method );

			if ( backend === 'webgpu' ) {

				track( renderer.backend.device, 'createRenderPipeline' );
				track( renderer.backend.device, 'createRenderPipelineAsync' );

			} else {

				track( renderer.backend, 'createRenderPipeline' );

			}

			try {

				renderer.setRenderTarget( target );
				renderer.shadowMap.enabled = true;

				await test( { assert, renderer, scene, camera, caster, receiver, calls, target } );

			} finally {

				for ( const reset of restore ) reset();
				renderer.debug.onNodeBuilderCreated = onNodeBuilderCreated;
				RendererUtils.restoreRendererState( renderer, state );
				Object.assign( renderer.shadowMap, shadowMap );
				for ( const child of scene.children ) if ( child.isLight ) child.dispose();
				material.alphaMap?.dispose();
				material.dispose();
				receiver.material.dispose();
				geometry.dispose();
				target.dispose();

			}

		} );

	}

}

function addLight( scene, Light ) {

	const light = new Light();
	light.position.set( 0, 2, 2 );
	light.castShadow = true;
	light.shadow.mapSize.set( 16, 16 );
	light.shadow.autoUpdate = false;
	light.shadow.needsUpdate = true;
	scene.add( light );
	return light;

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'Renderer', () => {

			for ( const [ Light, type ] of [[ DirectionalLight, PCFShadowMap ], [ SpotLight, VSMShadowMap ], [ PointLight, BasicShadowMap ]] ) {

				shadowTest( Light.name, async ( { assert, renderer, scene, camera, caster, receiver, calls, target } ) => {

					renderer.shadowMap.type = type;
					renderer.shadowMap.transmitted = type === PCFShadowMap;

					const light = addLight( scene, Light );
					const { shadow } = light;
					const { material } = caster;
					const map = new DataTexture( new Uint8Array( [ 255, 255, 255, 255 ] ), 1, 1 );
					map.needsUpdate = true;

					material.alphaTest = 0.5;
					material.alphaMap = map;
					material.displacementMap = map;
					material.displacementScale = 0.1;
					material.displacementBias = - 0.1;
					material.shadowSide = DoubleSide;
					material.castShadowPositionNode = positionLocal.mul( 0.9 );
					material.transparent = type !== BasicShadowMap;
					material.transmission = type === BasicShadowMap ? 0.5 : 0;
					if ( renderer.shadowMap.transmitted ) material.castShadowNode = vec4( 1, 0, 0, 1 );

					scene.add( receiver, receiver.clone(), caster );
					scene.name = 'Main';
					camera.layers.enable( 1 );
					const context = renderer.contextNode;
					const renderObject = renderer.renderObject.bind( renderer );
					renderer.setRenderObjectFunction( renderObject );

					let built = false;
					renderer.debug.onNodeBuilderCreated = ( builder, object ) => {

						if ( object.object === caster && object.material.isShadowPassMaterial ) {

							built = true;
							const override = object.material;
							assert.strictEqual( object._sourceMaterial, material );
							assert.strictEqual( scene.overrideMaterial, override );
							assert.strictEqual( object.context.renderTarget, shadow.map );
							assert.strictEqual( renderer.getActiveCubeFace(), 0 );
							assert.strictEqual( override.alphaTest, material.alphaTest );
							assert.strictEqual( override.alphaMap, map );
							assert.strictEqual( override.positionNode, material.castShadowPositionNode );
							assert.strictEqual( override.displacementMap, map );
							assert.strictEqual( override.displacementScale, material.displacementScale );
							assert.strictEqual( override.displacementBias, material.displacementBias );
							assert.strictEqual( override.side, material.shadowSide );
							assert.true( override.transparent );

						}

					};

					let draws = 0;
					caster.onBeforeShadow = () => draws ++;

					const progress = [];
					const onProgress = ( { loaded, total } ) => {

						progress.push( [ loaded, total ] );
						assert.strictEqual( renderer.getRenderTarget(), target );
						assert.strictEqual( renderer.getRenderObjectFunction(), renderObject );
						assert.strictEqual( renderer.contextNode, context );
						assert.strictEqual( scene.overrideMaterial, null );
						assert.strictEqual( shadow.camera.layers.mask, 1 );
						assert.strictEqual( scene.name, 'Main' );
						assert.true( scene.matrixWorldAutoUpdate );

					};

					await renderer.compileAsync( scene, camera, null, { onProgress, yieldInterval: 0 } );

					// Three main draws, one caster, plus two receivers and two blur passes for VSM.
					const count = type === VSMShadowMap ? 8 : 4;
					assert.deepEqual( progress, Array.from( { length: count }, ( _, i ) => [ i + 1, count ] ) );
					assert.true( built, 'Compiled the caster with its own material state' );
					const method = renderer.backend.isWebGPUBackend ? 'createRenderPipelineAsync' : 'createRenderPipeline';
					assert.true( calls.every( call => call === method ), 'Only pipeline creation, no rendering or clearing' );
					if ( renderer.backend.isWebGPUBackend ) assert.true( calls.length >= ( type === VSMShadowMap ? 3 : 1 ) );
					assert.strictEqual( draws, 0 );
					assert.true( shadow.needsUpdate );

					calls.length = 0;
					renderer.render( scene, camera );

					assert.true( draws > 0, 'First render draws the shadow' );
					assert.false( shadow.needsUpdate );
					assert.deepEqual( calls.filter( method => method.startsWith( 'createRenderPipeline' ) ), [], 'All shadow pipelines were compiled' );

					const shadowMap = shadow.map;
					calls.length = 0;
					await renderer.compileAsync( scene, camera );
					assert.strictEqual( shadow.map, shadowMap );
					assert.false( shadow.needsUpdate, 'Recompiling preserves a static shadow' );
					assert.deepEqual( calls, [], 'Recompiling does not touch the shadow map' );

				} );

			}

			for ( const newCaster of [ true, false ] ) {

				shadowTest( newCaster ? 'new caster' : 'new receiver', async ( { assert, renderer, scene, camera, caster, receiver, calls, target } ) => {

					const light = addLight( scene, DirectionalLight );
					const mesh = newCaster ? caster : receiver;
					scene.add( newCaster ? receiver : caster );

					caster.material.transparent = true;
					caster.material.alphaTest = 0.25;

					if ( ! newCaster ) await renderer.compileAsync( scene, camera );

					scene.overrideMaterial = receiver.material;
					const attachments = mrt( { output } );
					renderer.setMRT( attachments );
					target.texture.name = 'output';

					let total = 0;
					await renderer.compileAsync( mesh, camera, scene, { onProgress: ( e ) => total = e.total } );

					assert.strictEqual( total, newCaster ? 2 : 1, 'Only queues shadow passes for the compiled object' );
					assert.strictEqual( renderer.getMRT(), attachments );
					assert.strictEqual( renderer.getRenderTarget(), target );
					assert.strictEqual( scene.overrideMaterial, receiver.material );
					assert.false( scene.overrideMaterial.transparent );
					assert.strictEqual( scene.overrideMaterial.alphaTest, 0 );

					scene.add( mesh );
					calls.length = 0;
					renderer.render( scene, camera );
					assert.false( light.shadow.needsUpdate );
					assert.deepEqual( calls.filter( method => method.startsWith( 'createRenderPipeline' ) ), [], 'Caster pipeline was ready' );

				} );

			}

			shadowTest( 'disabled shadows', async ( { assert, renderer, scene, camera, caster, receiver } ) => {

				const light = addLight( scene, DirectionalLight );
				scene.add( caster, receiver );
				renderer.shadowMap.enabled = false;

				await renderer.compileAsync( scene, camera );
				assert.strictEqual( light.shadow.map, null );
				assert.true( light.shadow.needsUpdate );

			} );

		} );

	} );

} );
