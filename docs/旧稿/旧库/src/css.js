// 放在最前面的 @layer，应用的任何类名都能覆盖
const css = `@layer kineko{
[data-k-stage]{position:relative;isolation:isolate;overflow:clip;height:100dvh}
.k-win,.k-win>div,.k-win>div>div,.k-win>div>div>div,.k-win>div>div>div>div,.k-win>div>div>div>div>div{position:absolute;inset:0;pointer-events:none}
.k-win{isolation:isolate}
.k-win[data-phase=under]{content-visibility:hidden;visibility:hidden}
.k-win[data-phase=sleep],.k-wait{visibility:hidden}
.k-page{position:absolute;inset:0;overflow:auto;pointer-events:auto;outline:none}
[data-k-door]{position:relative;isolation:isolate;pointer-events:none}
.k-hit{position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:auto}
.k-shell,.k-box{display:contents}
[data-k-door][data-still]>.k-shell{visibility:hidden}
[data-k-door]>.k-shell :is(a,button,input,select,textarea,label){pointer-events:auto}
[data-k-spot]{display:block;pointer-events:none;appearance:none;margin:0;border:0;padding:0;background:none}
.k-fixed{position:absolute;inset:0;z-index:9000;pointer-events:none}
.k-fixed>*{pointer-events:auto}
.k-anchor{position:absolute;left:0;top:0;width:0;height:0;z-index:8000;visibility:hidden}
.k-anchor>div{position:absolute;width:0;height:0}
.k-anchor>div>div{position:absolute;translate:-50% -50%}
:is(a,abbr,b,cite,code,em,i,kbd,label,mark,q,s,small,span,strong,sub,sup,time,u,var)[data-part]:not([data-scope]){display:inline-block}
[data-still],[data-still] *{transition:none!important}
[data-k-stage][data-k-off] :is(.k-page,.k-fixed>*,.k-hit,.k-shell :is(a,button,input,select,textarea,label)){pointer-events:none}
}`;

if (typeof document !== 'undefined' && !document.querySelector('style[data-kineko]')) {
  const style = document.createElement('style');
  style.dataset.kineko = '';
  style.textContent = css;
  document.head.prepend(style);
}
