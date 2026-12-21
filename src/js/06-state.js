/* ================= state ================= */
const S={notes:{},groups:{},days:{},templates:{},sel:new Set(),mode:'normal',editGroup:null,cfg:{pastOn:false,pastStyle:'fill',start:new Date().getFullYear(),count:1,layout:'col',autoStripe:false}};
const V={x:0,y:0,s:0.2};
const vp=$('vp'),board=$('board');
const cells=new Map();      // key -> cell element
const chipLayers={};        // "y-m" -> {grid,off}
const CHIPS=[];let chipLs=0,chipRAF=0;  // group labels on the board
let db=null;

