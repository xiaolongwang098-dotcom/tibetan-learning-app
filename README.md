# 雪域阶梯 · 藏语学习

一个以藏语拉萨音为主的学习工具，支持分组背词、间隔复习、威利转写测验、阅读词汇、词典和拆词练习。应用可作为网页、离线 PWA 或 Android App 运行。

## 运行演示

需要 Node.js 22 或更新版本。

~~~sh
npm ci
npm run dev
~~~

也可以使用 npm run build 构建到 dist/，再通过 npm run preview 检查。生产版通过 Service Worker 缓存界面、字体和词表。网页离线功能需要 HTTPS 或 localhost。

公开版随附 35 个演示词条和两个自编阅读章节，可以体验背词、复习、测验和词典搜索。

## 使用自己的词表

把你有权使用的四份 JSON 放入项目根目录下的 **local-data/**，然后重新启动或构建。Git 会忽略该目录。使用自备词表打包或部署时，构建产物会包含这些词表。

| 文件 | 结构 |
| --- | --- |
| core_vocab.json | 基础词列表，字段见 VocabWord |
| advanced_vocab.json | 进阶词列表，字段见 VocabWord |
| reader_vocab.json | 阅读章节和词表，字段见 ReaderDataset |
| dictionary.json | 词典条目，字段见 DictTuple |

结构定义见 [src/types.ts](src/types.ts)，可直接参考 [demo-data/](demo-data/) 中的示例。请为每个词条使用稳定的编号。应用按规范化后的藏文词形关联进度，词形相同的条目会共享学习历史。

## 构建 Android

安装 JDK 21 与 Android SDK 35，并设置 ANDROID_HOME，或在 Android Studio 中配置 SDK 路径。

~~~sh
npm ci
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
~~~

Windows 下把最后一条命令换成 gradlew.bat assembleDebug。调试 APK 输出到 android/app/build/outputs/apk/debug/。调试包使用构建机的签名，同包名且签名一致时才能覆盖安装。

## 学习数据

进度、收藏、笔记和个人资料保存在当前设备的应用存储中。学习进度可以从「我的 → 学习设置 → 数据管理」导出或恢复。头像与昵称存放在独立的本机资料中。

## 许可证

项目自有源码和演示词表采用 [MIT](LICENSE)。Noto Serif Tibetan 字体采用 [SIL Open Font License 1.1](public/licenses/NotoSerifTibetan-OFL.txt)。Android 工程内的上游模板及 Gradle Wrapper 适用各自的许可证，见 [第三方说明](THIRD_PARTY_NOTICES.md)。
