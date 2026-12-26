import { WebGLPrograms, materialUsesLightParameters } from '../../../../../src/renderers/webgl/WebGLPrograms.js';
import { Material } from '../../../../../src/materials/Material.js';
import { BasicShadowMap, PCFShadowMap, VSMShadowMap, NoToneMapping, SRGBColorSpace } from '../../../../../src/constants.js';
import { BufferGeometry } from '../../../../../src/core/BufferGeometry.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { Fog } from '../../../../../src/scenes/Fog.js';
import { FogExp2 } from '../../../../../src/scenes/FogExp2.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { MeshBasicMaterial } from '../../../../../src/materials/MeshBasicMaterial.js';
import { MeshDepthMaterial } from '../../../../../src/materials/MeshDepthMaterial.js';
import { MeshDistanceMaterial } from '../../../../../src/materials/MeshDistanceMaterial.js';
import { MeshNormalMaterial } from '../../../../../src/materials/MeshNormalMaterial.js';
import { MeshMatcapMaterial } from '../../../../../src/materials/MeshMatcapMaterial.js';
import { LineBasicMaterial } from '../../../../../src/materials/LineBasicMaterial.js';
import { LineDashedMaterial } from '../../../../../src/materials/LineDashedMaterial.js';
import { PointsMaterial } from '../../../../../src/materials/PointsMaterial.js';
import { SpriteMaterial } from '../../../../../src/materials/SpriteMaterial.js';
import { MeshLambertMaterial } from '../../../../../src/materials/MeshLambertMaterial.js';
import { MeshPhongMaterial } from '../../../../../src/materials/MeshPhongMaterial.js';
import { MeshToonMaterial } from '../../../../../src/materials/MeshToonMaterial.js';
import { MeshStandardMaterial } from '../../../../../src/materials/MeshStandardMaterial.js';
import { MeshPhysicalMaterial } from '../../../../../src/materials/MeshPhysicalMaterial.js';
import { ShadowMaterial } from '../../../../../src/materials/ShadowMaterial.js';
import { ShaderMaterial } from '../../../../../src/materials/ShaderMaterial.js';
import { RawShaderMaterial } from '../../../../../src/materials/RawShaderMaterial.js';
import NodeMaterial from '../../../../../src/materials/nodes/NodeMaterial.js';

function createPrograms( shadowMapEnabled = false, shadowMapType = PCFShadowMap ) {

	const renderer = {
		getRenderTarget: () => null,
		outputColorSpace: SRGBColorSpace,
		toneMapping: NoToneMapping,
		shadowMap: {
			enabled: shadowMapEnabled,
			type: shadowMapType
		},
		state: {
			buffers: {
				depth: {
					getReversed: () => false
				}
			}
		}
	};

	const environments = {
		get: () => null
	};

	const extensions = {
		has: () => false
	};

	const capabilities = {
		logarithmicDepthBuffer: false,
		precision: 'highp',
		getMaxPrecision: ( precision ) => precision
	};

	const clipping = {
		numPlanes: 0,
		numIntersection: 0
	};

	return {
		renderer,
		programs: new WebGLPrograms( renderer, environments, extensions, capabilities, {}, clipping )
	};

}

function createLightsState( overrides = {} ) {

	return {
		sun: [],
		directional: [],
		point: [],
		spot: [],
		spotLightMap: [],
		rectArea: [],
		hemi: [],
		sunShadowMap: [],
		directionalShadowMap: [],
		pointShadowMap: [],
		spotShadowMap: [],
		numSpotLightShadowsWithMaps: 0,
		...overrides
	};

}

const LIGHT_COUNT_KEYS = [
	'numSunLights',
	'numDirLights',
	'numPointLights',
	'numSpotLights',
	'numSpotLightMaps',
	'numRectAreaLights',
	'numHemiLights',
	'numSunLightShadows',
	'numDirLightShadows',
	'numPointLightShadows',
	'numSpotLightShadows',
	'numSpotLightShadowsWithMaps',
	'numLightProbeGrids'
];

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGL', () => {

		QUnit.module( 'WebGLPrograms', () => {

			QUnit.test( 'unlit built-in materials normalize light, shadow, and probe parameters', ( assert ) => {

				const unlitMaterials = [
					new MeshDepthMaterial(),
					new MeshDistanceMaterial(),
					new MeshNormalMaterial(),
					new MeshBasicMaterial(),
					new MeshMatcapMaterial(),
					new LineBasicMaterial(),
					new LineDashedMaterial(),
					new PointsMaterial(),
					new SpriteMaterial()
				];

				const scene = new Scene();
				const object = new Mesh( new BufferGeometry() );

				const states = [
					{
						shadowMapEnabled: false,
						shadowMapType: BasicShadowMap,
						lights: createLightsState(),
						shadows: [],
						grids: []
					},
					{
						shadowMapEnabled: true,
						shadowMapType: PCFShadowMap,
						lights: createLightsState( {
							sun: [ {} ],
							directional: [ {}, {} ],
							point: [ {} ],
							spot: [ {} ],
							spotLightMap: [ {} ],
							rectArea: [ {} ],
							hemi: [ {} ],
							sunShadowMap: [ {} ],
							directionalShadowMap: [ {} ],
							pointShadowMap: [ {} ],
							spotShadowMap: [ {} ],
							numSpotLightShadowsWithMaps: 1
						} ),
						shadows: [ {} ],
						grids: [ { texture: {} }, { texture: null } ]
					},
					{
						shadowMapEnabled: true,
						shadowMapType: VSMShadowMap,
						lights: createLightsState( { directional: [ {} ], directionalShadowMap: [ {} ] } ),
						shadows: [ {} ],
						grids: [ { texture: {} }, { texture: {} } ]
					}
				];

				for ( const material of unlitMaterials ) {

					const keys = new Set();

					for ( const state of states ) {

						const { programs } = createPrograms( state.shadowMapEnabled, state.shadowMapType );
						const parameters = programs.getParameters( material, state.lights, state.shadows, scene, object, state.grids );
						keys.add( programs.getProgramCacheKey( parameters ) );

						for ( const prop of LIGHT_COUNT_KEYS ) {

							assert.strictEqual( parameters[ prop ], 0, `${ material.type } ${ prop } is 0` );

						}

						assert.strictEqual( parameters.shadowMapEnabled, false, `${ material.type } shadowMapEnabled is false` );
						assert.strictEqual( parameters.shadowMapType, BasicShadowMap, `${ material.type } shadowMapType is BasicShadowMap` );

					}

					assert.strictEqual( keys.size, 1, `${ material.type } shares one program cache key across lighting states` );

				}

			} );

			QUnit.test( 'lit built-in materials keep light, shadow, and probe parameters', ( assert ) => {

				const litMaterials = [
					new MeshLambertMaterial(),
					new MeshPhongMaterial(),
					new MeshToonMaterial(),
					new MeshStandardMaterial(),
					new MeshPhysicalMaterial(),
					new ShadowMaterial()
				];

				const scene = new Scene();
				const object = new Mesh( new BufferGeometry() );

				const emptyLights = createLightsState();
				const populatedLights = createLightsState( {
					directional: [ {} ],
					point: [ {}, {} ],
					directionalShadowMap: [ {} ]
				} );

				for ( const material of litMaterials ) {

					const { programs: programsEmpty } = createPrograms( false, BasicShadowMap );
					const paramsEmpty = programsEmpty.getParameters( material, emptyLights, [], scene, object, [] );
					const keyEmpty = programsEmpty.getProgramCacheKey( paramsEmpty );

					const { programs: programsLit } = createPrograms( false, BasicShadowMap );
					const paramsLit = programsLit.getParameters( material, populatedLights, [], scene, object, [] );
					const keyLit = programsLit.getProgramCacheKey( paramsLit );

					const { programs: programsShadow } = createPrograms( true, PCFShadowMap );
					const paramsShadow = programsShadow.getParameters( material, populatedLights, [ {} ], scene, object, [] );
					const keyShadow = programsShadow.getProgramCacheKey( paramsShadow );

					const { programs: programsVsm } = createPrograms( true, VSMShadowMap );
					const paramsVsm = programsVsm.getParameters( material, populatedLights, [ {} ], scene, object, [] );
					const keyVsm = programsVsm.getProgramCacheKey( paramsVsm );

					const { programs: programsProbe } = createPrograms( true, VSMShadowMap );
					const paramsProbe = programsProbe.getParameters( material, populatedLights, [ {} ], scene, object, [ { texture: {} } ] );
					const keyProbe = programsProbe.getProgramCacheKey( paramsProbe );

					assert.strictEqual( paramsLit.numDirLights, 1, `${ material.type } preserves numDirLights` );
					assert.strictEqual( paramsLit.numPointLights, 2, `${ material.type } preserves numPointLights` );
					assert.strictEqual( paramsShadow.shadowMapEnabled, true, `${ material.type } preserves shadowMapEnabled` );
					assert.strictEqual( paramsVsm.shadowMapType, VSMShadowMap, `${ material.type } preserves shadowMapType` );
					assert.strictEqual( paramsProbe.numLightProbeGrids, 1, `${ material.type } preserves numLightProbeGrids` );

					const keys = new Set( [ keyEmpty, keyLit, keyShadow, keyVsm, keyProbe ] );
					assert.strictEqual( keys.size, 5, `${ material.type } splits cache keys across lighting/shadow/probe states` );

				}

			} );

			QUnit.test( 'spotlight maps and light probe grids handle overlap and null textures', ( assert ) => {

				const scene = new Scene();
				const object = new Mesh( new BufferGeometry() );
				const litMaterial = new MeshStandardMaterial();
				const unlitMaterial = new MeshBasicMaterial();

				const { programs } = createPrograms( false, PCFShadowMap );

				const mappedLights = createLightsState( {
					spot: [ {}, {} ],
					spotLightMap: [ {}, {} ],
					spotShadowMap: [ {} ],
					numSpotLightShadowsWithMaps: 1
				} );

				const gridsNull = [ { texture: null }, { texture: null } ];
				const gridsValid = [ { texture: null }, { texture: {} } ];

				const litNull = programs.getParameters( litMaterial, mappedLights, [], scene, object, gridsNull );
				const litValid = programs.getParameters( litMaterial, mappedLights, [], scene, object, gridsValid );

				assert.strictEqual( litNull.numSpotLightMaps, 2 );
				assert.strictEqual( litNull.numSpotLightShadows, 1 );
				assert.strictEqual( litNull.numSpotLightShadowsWithMaps, 1 );
				assert.strictEqual( litNull.shadowMapEnabled, false );
				assert.strictEqual( litNull.numLightProbeGrids, 0 );
				assert.strictEqual( litValid.numLightProbeGrids, 1 );
				assert.notStrictEqual(
					programs.getProgramCacheKey( litNull ),
					programs.getProgramCacheKey( litValid ),
					'valid light probe grid splits lit cache key'
				);

				const unlitNull = programs.getParameters( unlitMaterial, mappedLights, [], scene, object, gridsNull );
				const unlitValid = programs.getParameters( unlitMaterial, mappedLights, [], scene, object, gridsValid );

				assert.strictEqual( unlitValid.numSpotLightMaps, 0 );
				assert.strictEqual( unlitValid.numSpotLightShadowsWithMaps, 0 );
				assert.strictEqual( unlitValid.numLightProbeGrids, 0 );
				assert.strictEqual(
					programs.getProgramCacheKey( unlitNull ),
					programs.getProgramCacheKey( unlitValid ),
					'unlit cache key ignores light probe grids and spotlight maps'
				);

			} );

			QUnit.test( 'fog normalization ignores scene fog when material.fog is not true', ( assert ) => {

				const object = new Mesh( new BufferGeometry() );
				const lights = createLightsState();
				const { programs } = createPrograms();

				const scenes = [
					new Scene(),
					Object.assign( new Scene(), { fog: new Fog( 0xffffff, 1, 10 ) } ),
					Object.assign( new Scene(), { fog: new FogExp2( 0xffffff, 0.1 ) } )
				];

				const fogDisabledMaterials = [
					new MeshDepthMaterial(),
					new MeshDistanceMaterial(),
					new MeshNormalMaterial(),
					new MeshBasicMaterial( { fog: false } ),
					new MeshStandardMaterial( { fog: false } )
				];

				for ( const material of fogDisabledMaterials ) {

					const keys = new Set();

					for ( const scene of scenes ) {

						const parameters = programs.getParameters( material, lights, [], scene, object, [] );
						keys.add( programs.getProgramCacheKey( parameters ) );

						assert.strictEqual( parameters.fog, false, `${ material.type } fog is false` );
						assert.strictEqual( parameters.useFog, false, `${ material.type } useFog is false` );
						assert.strictEqual( parameters.fogExp2, false, `${ material.type } fogExp2 is false` );

					}

					assert.strictEqual( keys.size, 1, `${ material.type } keeps one cache key across fog states` );

				}

				const fogEnabledMaterials = [
					new MeshBasicMaterial(),
					new MeshMatcapMaterial(),
					new LineBasicMaterial(),
					new LineDashedMaterial(),
					new PointsMaterial(),
					new SpriteMaterial(),
					new MeshStandardMaterial()
				];

				for ( const material of fogEnabledMaterials ) {

					const keys = new Set();

					for ( const scene of scenes ) {

						const parameters = programs.getParameters( material, lights, [], scene, object, [] );
						keys.add( programs.getProgramCacheKey( parameters ) );

					}

					assert.strictEqual( keys.size, 3, `${ material.type } distinguishes no fog, Fog, and FogExp2` );

				}

			} );

			QUnit.test( 'custom shaders and onBeforeCompile overrides preserve lighting and fog parameters', ( assert ) => {

				const scene = new Scene();
				scene.fog = new FogExp2( 0xffffff, 0.05 );
				const object = new Mesh( new BufferGeometry() );

				const lights = createLightsState( {
					directional: [ {} ],
					point: [ {} ],
					spotLightMap: [ {} ],
					directionalShadowMap: [ {} ]
				} );
				const shadows = [ {} ];
				const grids = [ { texture: {} } ];

				const { programs } = createPrograms( true, VSMShadowMap );

				const customBasic = new MeshBasicMaterial( { fog: false } );
				customBasic.onBeforeCompile = ( shader ) => shader;

				class CustomBasicMaterial extends MeshBasicMaterial {

					onBeforeCompile( shader ) {

						return shader;

					}

				}

				const subclassBasic = new CustomBasicMaterial( { fog: false } );

				const customMaterials = [
					new ShaderMaterial( { lights: false, fog: false } ),
					new ShaderMaterial( { lights: true, fog: false } ),
					new RawShaderMaterial( { lights: false, fog: false } ),
					new NodeMaterial(),
					customBasic,
					subclassBasic
				];

				const emptyLights = createLightsState();
				const linearFogScene = new Scene();
				linearFogScene.fog = new Fog( 0xffffff, 1, 10 );

				for ( const material of customMaterials ) {

					assert.strictEqual( materialUsesLightParameters( material ), true, `${ material.type } uses light parameters` );

					const parameters = programs.getParameters( material, lights, shadows, scene, object, grids );

					assert.strictEqual( parameters.numDirLights, 1, `${ material.type } preserves numDirLights` );
					assert.strictEqual( parameters.numPointLights, 1, `${ material.type } preserves numPointLights` );
					assert.strictEqual( parameters.numSpotLightMaps, 1, `${ material.type } preserves numSpotLightMaps` );
					assert.strictEqual( parameters.numDirLightShadows, 1, `${ material.type } preserves numDirLightShadows` );
					assert.strictEqual( parameters.numLightProbeGrids, 1, `${ material.type } preserves numLightProbeGrids` );
					assert.strictEqual( parameters.shadowMapEnabled, true, `${ material.type } preserves shadowMapEnabled` );
					assert.strictEqual( parameters.shadowMapType, VSMShadowMap, `${ material.type } preserves shadowMapType` );
					assert.strictEqual( parameters.fog, true, `${ material.type } preserves scene fog parameter` );
					assert.strictEqual( parameters.fogExp2, true, `${ material.type } preserves scene fogExp2 parameter` );

					const linearFogParams = programs.getParameters( material, emptyLights, [], linearFogScene, object, [] );
					assert.strictEqual( linearFogParams.fog, true, `${ material.type } linear fog flag` );
					assert.strictEqual( linearFogParams.fogExp2, undefined, `${ material.type } linear fogExp2 matches existing behavior` );

					if ( material.isRawShaderMaterial !== true ) {

						const emptyParams = programs.getParameters( material, emptyLights, [], scene, object, [] );
						assert.notStrictEqual(
							programs.getProgramCacheKey( emptyParams ),
							programs.getProgramCacheKey( parameters ),
							`${ material.type } cache key still splits across lighting states`
						);

					}

				}

				// global Material.prototype.onBeforeCompile patch is still detected
				const originalOnBeforeCompile = Material.prototype.onBeforeCompile;

				try {

					Material.prototype.onBeforeCompile = ( shader ) => shader;

					const patchedBasic = new MeshBasicMaterial( { fog: false } );
					const params = programs.getParameters( patchedBasic, lights, shadows, scene, object, grids );

					assert.strictEqual( materialUsesLightParameters( patchedBasic ), true, 'patched prototype uses light parameters' );
					assert.strictEqual( params.numDirLights, 1, 'patched prototype preserves numDirLights' );
					assert.strictEqual( params.numLightProbeGrids, 1, 'patched prototype preserves numLightProbeGrids' );
					assert.strictEqual( params.fog, true, 'patched prototype preserves fog' );

				} finally {

					Material.prototype.onBeforeCompile = originalOnBeforeCompile;

				}

			} );

		} );

	} );

} );
