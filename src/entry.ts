import {yard} from './yard/main';
import {boot} from './mission/main';
import {openDesk} from './chapter/desk';
const params = new URLSearchParams(location.search);
if(params.has('yard')){
  document.title='生存21天 · 林场采运';
  document.getElementById('mission-ui')?.remove();yard();
}else if(params.get('chapter') === '1'){
  openDesk();
}else boot();
