import type {PackageManifest} from './onlineFontUnpack';
import type {AdmissionRecord} from './onlineFontAdmission';
export interface MaterializedAsset {file:string;data:ArrayBuffer}
export interface MaterializedFont {manifest:PackageManifest;admission:AdmissionRecord;assets:MaterializedAsset[]}
