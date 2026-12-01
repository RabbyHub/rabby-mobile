#!/usr/bin/env node

const Axios = require('axios');
const { createHmac } = require('crypto');
const fs = require('fs');

const chatURL =
  process.env.RABBY_MOBILE_LARK_CHAT_URL || process.env.LARK_CHAT_URL;
if (!chatURL) {
  throw new Error('RABBY_MOBILE_LARK_CHAT_URL is not set');
}
const chatSecret =
  process.env.RABBY_MOBILE_LARK_CHAT_SECRET || process.env.LARK_CHAT_SECRET;
if (!chatSecret) {
  throw new Error('RABBY_MOBILE_LARK_CHAT_SECRET is not set');
}

const ciCommitURL = process.env.BUILD_CI_COMMIT_URL || '';

function loadLarkHelpers() {
  return require('./libs/lark');
}

function makeLarkSign(secret) {
  const timestamp = Date.now();
  const timeSec = Math.floor(timestamp / 1000);
  const stringToSign = `${timeSec}\n${secret}`;
  const Signature = createHmac('sha256', stringToSign)
    .digest()
    .toString('base64');

  return {
    timeSec,
    Signature,
  };
}

// sendMessage with axios
async function sendMessage({
  platform = 'android',
  isFastBuild = false,
  downloadURL = '',
  larkDriveURL = '',
  actionsJobUrl = '',
  gitCommitURL = '',
  gitRefURL = '',
  triggers = [],
  android16kbReportText = '',
}) {
  const { generateQRCodeImageBuffer, uploadImageToLark } = loadLarkHelpers();
  const { timeSec, Signature } = makeLarkSign(chatSecret);

  // dedupe
  triggers = [...new Set(triggers)];

  const headers = {
    'Content-Type': 'application/json',
    Signature: Signature,
  };

  const platformName = platform
    .replace('android', 'Android')
    .replace('ios', 'iOS');
  const isSignOnly = process.env.RABBY_MOBILE_SIGN_ONLY === 'true';

  let body = {
    timestamp: timeSec,
    sign: Signature,
    msg_type: 'post',
  };
  if (downloadURL === 'FAILED') {
    body.content = {
      post: {
        zh_cn: {
          title: `⚠️ [${platformName}] Rabby Mobile 打包失败! `,
          content: [
            [
              {
                tag: 'text',
                text: `请开发者点击下方的 Actions Job 链接检查 🔽`,
              },
            ],
            [{ tag: 'text', text: `---------` }],
            [
              { tag: 'text', text: `Actions Job: ` },
              { tag: 'a', href: actionsJobUrl, text: actionsJobUrl },
            ],
            [
              { tag: 'text', text: `Git Commit: ` },
              { tag: 'a', href: gitCommitURL, text: gitCommitURL },
            ],
            ciCommitURL && [
              { tag: 'text', text: `CI Commit: ` },
              { tag: 'a', href: ciCommitURL, text: ciCommitURL },
            ],
            gitRefURL && [
              { tag: 'text', text: `Git Ref: ` },
              { tag: 'text', text: gitRefURL },
            ],
            triggers.length && [
              { tag: 'text', text: `Triggers: ` },
              { tag: 'text', text: triggers.join(', ') },
            ],
            isSignOnly && [{ tag: 'text', text: `---` }],
            isSignOnly && [
              { tag: 'text', text: `本次任务：本地构建 + 云端仅签名。` },
            ],
          ].filter(Boolean),
        },
      },
    };

    const res = await Axios.post(chatURL, body, { headers });
    console.log(res.data);

    return;
  }

  const qrcodeImgBuf = await generateQRCodeImageBuffer(downloadURL);
  const image_key = await uploadImageToLark(qrcodeImgBuf);

  body = {
    timestamp: timeSec,
    sign: Signature,
    // msg_type: 'text',
    // content: {
    //     text: message,
    // },
    msg_type: 'post',
    content: {
      post: {
        zh_cn: {
          title: `📱 [${platformName}] Rabby Mobile 预览包已生成 🚀 `,
          content: [
            platform === 'android' && [
              { tag: 'text', text: `下载链接: ` },
              { tag: 'a', href: downloadURL, text: downloadURL },
            ],
            larkDriveURL && [
              { tag: 'text', text: `Lark Drive: ` },
              { tag: 'a', href: larkDriveURL, text: larkDriveURL },
            ],
            isFastBuild && [
              { tag: 'text', text: `📢📢📢 注意: ` },
              {
                tag: 'text',
                text: `该预览包来自 FastBuild, 若存在其它安装问题请联系开发者重新打包`,
              },
            ],
            platform === 'android' &&
              android16kbReportText && [
                { tag: 'text', text: android16kbReportText },
              ],
            [
              { tag: 'text', text: `二维码，拿 📱 扫一下 🔽` },
              { tag: 'img', image_key },
            ],
            // [
            //   { tag: 'img', image_key: 'img_1' },
            // ]
            [{ tag: 'text', text: `---------` }],
            [
              { tag: 'text', text: `Actions Job: ` },
              { tag: 'a', href: actionsJobUrl, text: actionsJobUrl },
            ],
            [
              { tag: 'text', text: `Git Commit: ` },
              { tag: 'a', href: gitCommitURL, text: gitCommitURL },
            ],
            ciCommitURL && [
              { tag: 'text', text: `CI Commit: ` },
              { tag: 'a', href: ciCommitURL, text: ciCommitURL },
            ],
            gitRefURL && [
              { tag: 'text', text: `Git Ref: ` },
              { tag: 'text', text: gitRefURL },
            ],
            triggers.length && [
              { tag: 'text', text: `Triggers: ` },
              { tag: 'text', text: triggers.join(', ') },
            ],
            isSignOnly && [{ tag: 'text', text: `---` }],
            isSignOnly && [
              { tag: 'text', text: `本次任务：本地构建 + 云端仅签名。` },
            ],
            isSignOnly &&
              process.env.RABBY_MOBILE_SIGN_ONLY_SOURCE_SHA && [
                {
                  tag: 'text',
                  text: `Source: ${process.env.RABBY_MOBILE_SIGN_ONLY_SOURCE_SHA}`,
                },
              ],
            isSignOnly &&
              process.env.RABBY_MOBILE_SIGN_ONLY_SOURCE_DIRTY === 'true' && [
                {
                  tag: 'text',
                  text: `注意: 本地产物构建时工作区包含未提交改动。`,
                },
              ],
          ].filter(Boolean),
        },
      },
    },
  };

  const res = await Axios.post(chatURL, body, { headers });
  console.log(res.data);
}

async function sendTextMessage({ title, lines = [] }) {
  const { timeSec, Signature } = makeLarkSign(chatSecret);

  const headers = {
    'Content-Type': 'application/json',
    Signature: Signature,
  };

  const content = lines.filter(Boolean).map(text => [{ tag: 'text', text }]);

  const body = {
    timestamp: timeSec,
    sign: Signature,
    msg_type: 'post',
    content: {
      post: {
        zh_cn: {
          title,
          content,
        },
      },
    },
  };

  const res = await Axios.post(chatURL, body, { headers });
  console.log(res.data);
}

function onError() {
  console.error('[notify-lark] request failed');
  process.exitCode = 1;
}

const args = process.argv.slice(2);

if (!process.env.CI && args[0] === 'get-token') {
  const { getLarkToken } = loadLarkHelpers();
  getLarkToken()
    .then(() => {
      console.log('[notify-lark] get-token succeeded');
    })
    .catch(onError);
} else if (args[0] === 'text') {
  sendTextMessage({
    title: args[1] || 'Rabby Mobile Notification',
    lines: args.slice(2),
  }).catch(onError);
} else if (args[0]) {
  const android16kbReportTextPath =
    process.env.RABBY_MOBILE_ANDROID_16KB_REPORT_TEXT;
  const android16kbReportText =
    android16kbReportTextPath && fs.existsSync(android16kbReportTextPath)
      ? fs.readFileSync(android16kbReportTextPath, 'utf8').trim()
      : '';
  sendMessage({
    downloadURL: args[0],
    larkDriveURL: process.env.RABBY_MOBILE_LARK_DRIVE_URL || '',
    platform: args[1],
    isFastBuild: args[2] === 'true',
    actionsJobUrl: process.env.GIT_ACTIONS_JOB_URL,
    gitCommitURL: process.env.GIT_COMMIT_URL,
    gitRefURL: process.env.GIT_REF_URL,
    triggers: [
      process.env.GITHUB_TRIGGERING_ACTOR,
      process.env.GITHUB_ACTOR,
    ].filter(Boolean),
    android16kbReportText,
  }).catch(onError);
} else {
  console.log('[notify-lark] no message');
}
