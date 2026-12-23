import {yard} from './yard/main';
import {boot} from './mission/main';
if(new URLSearchParams(location.search).has('yard')){
  document.title='生存21天 · 林场采运';
  document.getElementById('mission-ui')?.remove();yard();
}else boot();
