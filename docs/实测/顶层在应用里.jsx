// 对照：接管这件事写在 React 应用里。底色要等整包脚本下载、运行完才出得来。
import './协议反例.jsx';
document.documentElement.style.background = matchMedia('(prefers-color-scheme: dark)').matches ? '#1f1e22' : '#f4f2ed';
