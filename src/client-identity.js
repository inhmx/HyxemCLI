import {VERSION} from '../config.js'
export function getClientIdentity(){
 return {userAgent:'detailed',version:VERSION,client:'hyxemcli',attribution:{name:'HyxemCLI',url:'https://t.me/HyxemAi',categories:['cli-agent']}}
}
