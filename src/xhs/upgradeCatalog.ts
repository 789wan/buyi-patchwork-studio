import type {StitchKind} from '../editor/model'
export interface ProPreview {id:string;name:string;type:'element'|'pattern';categoryId:string;cover:string}
export interface UpgradeCatalog {
  previews:ProPreview[]
  fabrics:{key:string;name:string}[]
  stitches:StitchKind[]
  totals:{elements:number;patterns:number;textiles:number;stitches:number}
}
// The release plugin generates cover-only previews from the current edition selection.
export const upgradeCatalog:UpgradeCatalog={previews:[],fabrics:[],stitches:[],totals:{elements:0,patterns:0,textiles:0,stitches:0}}
