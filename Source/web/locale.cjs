// 只接受界面消息键。插入的项目名称和用户文本不做二次替换。
const dictionaries = {
  'zh-CN': require('../Locales/zh-CN.json'),
  'en-US': require('../Locales/en-US.json'),
}
const languages = { 'zh-CN': '简体中文', 'en-US': 'English' }
let active = 'zh-CN'
// 项目切换与冷启动都以本机偏好为准。
function setLanguage(code) {
  active = Object.hasOwn(dictionaries, code) ? code : 'zh-CN'
  if (typeof document !== 'undefined') document.documentElement.lang = active
  return active
}
// 使用位置参数允许两种语言调整句子语序。
function tr(key, ...args) {
  const value = dictionaries[active][key] ?? dictionaries['zh-CN'][key] ?? key
  return args.length ? value.replace(/\{(\d+)\}/g, (_, i) => String(args[i])) : value
}
module.exports = { languages, setLanguage, tr }
