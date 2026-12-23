import { Image } from 'react-native';

const DEFAULT_TOKEN_ICON =
  'https://assets.debank.com/static/media/default.99a115ad939329c9a25b45d3cdecf56f.svg';

// Not available on the token CDN, so these are bundled with the app.
const EUSDE_ICON = Image.resolveAssetSource(
  require('@/assets2024/images/lending/token-eusde.png'),
).uri;
const PT_USDE_ICON = Image.resolveAssetSource(
  require('@/assets2024/images/lending/token-pt-usde.png'),
).uri;
const PT_SUSDE_ICON = Image.resolveAssetSource(
  require('@/assets2024/images/lending/token-pt-susde.png'),
).uri;
const PT_EUSDE_ICON = Image.resolveAssetSource(
  require('@/assets2024/images/lending/token-pt-eusde.png'),
).uri;

const TOKEN_ICON_MAP_PNG: Record<string, string> = {
  ETH: 'https://static.debank.com/image/coin/logo_url/eth/6443cdccced33e204d90cb723c632917.png',
  WBTC: 'https://static.debank.com/image/coin/logo_url/wbtc/6093319ef8f19931d7c2f94b817f53ea.png',
  USDT: 'https://static.debank.com/image/coin/logo_url/usdt/23af7472292cb41dc39b3f1146ead0fe.png',
  EURC: 'https://static.debank.com/image/eth_token/logo_url/0x1abaea1f7c830bd89acc67ec4af516284b1bc33c/790d0c3a6da87111b66255c0d57108fa.png',
  USDC: 'https://static.debank.com/image/coin/logo_url/usdc/e87790bfe0b3f2ea855dc29069b38818.png',
  AAVE: 'https://static.debank.com/image/eth_token/logo_url/0x7fc66500c84a76ad7e9c93437bfc5ac33e2ddae9/7baf403c819f679dc1c6571d9d978f21.png',
  LINK: 'https://static.debank.com/image/coin/logo_url/chainlink/ec9f53931b5e0ae59925b2cb3e593df5.png',
  DAI: 'https://static.debank.com/image/coin/logo_url/dai/2eba06def7ef8749c028514b2a393165.png',
  BAL: 'https://static.debank.com/image/eth_token/logo_url/0xba100000625a3754423978a60c9317c58a424e3d/52990c207f4001bd9090dfd90e54374a.png',
  EUROC:
    'https://static.debank.com/image/eth_token/logo_url/0x1abaea1f7c830bd89acc67ec4af516284b1bc33c/08e1b4214f9f2c9a0744c74ff08761f1.png',
  CRV: 'https://static.debank.com/image/eth_token/logo_url/0xd533a949740bb3306d119cc777fa900ba034cd52/38f4cbac8fb4ac70c384a65ae0cca337.png',
  UNI: 'https://static.debank.com/image/coin/logo_url/UNI/47811c297b7e925efb3d9baddf972bd7.png',
  LDO: 'https://static.debank.com/image/coin/logo_url/lido/c3268bfb377ea85bcb6cab65a6044713.png',
  MKR: 'https://static.debank.com/image/coin/logo_url/maker/877d4705fd92e43afa5c436588abd235.png',
  '1INCH':
    'https://static.debank.com/image/eth_token/logo_url/0x111111111117dc0aa78b770fa6a738034120c302/2441b15b32406dc7d163ba4c1c6981d3.png',
  RPL: 'https://static.debank.com/image/eth_token/logo_url/0xd33526068d116ce69f19a9ee46f0bd304f21a51f/0dac0c5e1dd543fb62581f0756e0b11f.png',
  LUSD: 'https://static.debank.com/image/eth_token/logo_url/0x5f98805a4e8be255a32880fdec7f6728c6568ba0/842c789889d392cd0d54c30451d4239f.png',
  'LEGACY FRAX':
    'https://static.debank.com/image/coin/logo_url/legacy_frax/e9ed792d23e1b9f0449b650a411006d5.png',
  SNX: 'https://static.debank.com/image/eth_token/logo_url/0xc011a73ee8576fb46f5e1c5751ca3b9fe0af2a6f/fb568c26c7902169572abe8fa966e791.png',
  ENS: 'https://static.debank.com/image/eth_token/logo_url/0xc18360217d8f7ab5e7c516566761ea12ce7f9d72/034d454d78d7be7f9675066fdb63e114.png',

  STETH:
    'https://static.debank.com/image/eth_token/logo_url/0xae7ab96520de3a18e5e111b5eaab095312d7fe84/e4f2c8b4d0b254fe8e04880ff76d872e.png',
  CBBTC:
    'https://static.debank.com/image/eth_token/logo_url/0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf/a4ae837a6ca2fc45f07a74898cc4ba45.png',
  USDE: 'https://static.debank.com/image/eth_token/logo_url/0x4c9edd5852cd905f086c759e8383e09bff1e68b3/1228d6e73f70f37ec1f6fe02a3bbe6ff.png',
  OSETH:
    'https://static.debank.com/image/eth_token/logo_url/0xf1c9acdc66974dfb6decb12aa385b9cd01190e38/4b9f533a91f012c8b142dd3b0755adae.png',
  RLUSD:
    'https://static.debank.com/image/eth_token/logo_url/0x8292bb45bf1ee4d140127049757c2e0ff06317ed/d7ea2a4be87b2df635d12b77b99dcc24.png',
  LBTC: 'https://static.debank.com/image/eth_token/logo_url/0x8236a87084f8b84306f72007f36f2618a5634494/e63f839c2285bae18b83e42853bc0cf2.png',
  TBTC: 'https://static.debank.com/image/eth_token/logo_url/0x18084fba666a33d37592fa2633fd49a74dd93a88/81d0f366026c3480d25d3c1dfa5b60d3.png',
  USCC: 'https://static.debank.com/image/eth_token/logo_url/0x14d60e7fdc0d71d8611742720e4c50e7a974020c/e8a4d40c295db75998a4dc97b935ad85.png',
  PYUSD:
    'https://static.debank.com/image/eth_token/logo_url/0x6c3ea9036406852006290770bedfcaba0e23a0e8/8af98a6a2c36c107eeb4b349fddb51b0.png',
  FBTC: 'https://static-assets.debank.com/files/15048fad-89ae-4248-9200-93b296fd3d2e.png',
  USDTB:
    'https://static.debank.com/image/eth_token/logo_url/0xc139190f447e929f090edeb554d95abb8b18ac1c/8bb5a15dce452282f8bd987d29a6746d.png',
  LTF: 'https://static.debank.com/image/base_token/logo_url/0x8c213ee79581ff4984583c6a801e5263418c4b86/df46d2f49ff2097c72c070583efc92bf.png',
  USDS: 'https://static.debank.com/image/eth_token/logo_url/0xdc035d45d973e3ec169d2276ddab16f1e407384f/78fbc2e73e33fa80fcecfaafa2074887.png',
  CBETH:
    'https://static.debank.com/image/eth_token/logo_url/0xbe9895146f7af43049ca1c1ae358b0541ea49704/1f287272a7d8439af0f6b281ebf0143e.png',
  XAUT: 'https://static.debank.com/image/eth_token/logo_url/0x68749665ff8d2d112fa859aa293f07a622782f38/a100487c27e4e6e5557ef770230c7f8b.png',
  JAAA: 'https://static.debank.com/image/eth_token/logo_url/0x5a0f93d040de44e78f251b03c43be9cf317dcf64/6e8dbde004a07f7ac158c5c11de6e2dd.png',
  USTB: 'https://static.debank.com/image/eth_token/logo_url/0x43415eb6ff9db7e26a15b704e7a3edce97d31c4e/e8a4d40c295db75998a4dc97b935ad85.png',
  CRVUSD:
    'https://static.debank.com/image/eth_token/logo_url/0xf939e0a03fb07f59a73314e73794be0e57ac1b4e/0eb208f018ae08f504b2c201172b8eea.png',
  KNC: 'https://static.debank.com/image/eth_token/logo_url/0xdefa4e8a7bcba345f687a2f1456f5edd9ce97202/1d25e188deb06e642ea6f4f4f8eb0a0c.png',

  WETH: 'https://static.debank.com/image/eth_token/logo_url/0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2/61844453e63cf81301f845d7864236f6.png',
  GHO: 'https://static.debank.com/image/eth_token/logo_url/0x40d16fc0246ad3160ccc09b8d0d3a2cd28ae6c2f/1fd570eeab44b1c7afad2e55b5545c42.png',
  STG: 'https://static.debank.com/image/eth_token/logo_url/0xaf5191b0de278c7286d6c7cc6ab6bb8a73ba2cd6/55886c6280173254776780fd8340cca7.png',
  FXS: 'https://static.debank.com/image/coin/logo_url/frax/c9fc14504dda4d18f661628d56f73606.png',
  WSTETH:
    'https://static.debank.com/image/eth_token/logo_url/0x7f39c581f595b53c5cb19bd0b3f8da6c935e2ca0/d0405a0d11669d4e75286d8dd808e19b.png',
  RETH: 'https://static.debank.com/image/eth_token/logo_url/0xae78736cd615f374d3085123a210448e74fc6393/0a56aa87c04449332f88702b2bd5f45c.png',
  SDAI: 'https://static.debank.com/image/eth_token/logo_url/0x83f20f44975d03b1b09e64809b757c47f942beea/78e145e5bbff293bf3332ac746085b80.png',
  WEETH:
    'https://static.debank.com/image/eth_token/logo_url/0xcd5fe23c85820f7b72d0926fc9b05b43e359b7ee/44da129be16d522a3255d2c066f2049a.png',
  ETHX: 'https://static.debank.com/image/eth_token/logo_url/0xa35b1b31ce002fbf2058d22f30f95d405200a15b/8858b381b2f2cd6336d5dfc9d9bc1e51.png',
  SUSDE:
    'https://static.debank.com/image/eth_token/logo_url/0x9d39a5de30e57443bff2a8307a4256c8797a3497/613e3c4b4b079a18bf8d7170d5b038bf.png',
  RSETH:
    'https://static.debank.com/image/eth_token/logo_url/0xa1290d69c65a6fe4df752f95823fae25cb99e5a7/9b29efed86aff5a64f238d6d30032f40.png',
  EBTC: 'https://static.debank.com/image/eth_token/logo_url/0x657e8c867d8b37dcc18fa4caead9c45eb088c642/71bde2eda82ede34c1cc72b32213948c.png',
  EUSDE: EUSDE_ICON,
  TETH: 'https://static.debank.com/image/eth_token/logo_url/0xd11c452fc99cf405034ee446803b6f6c1f6d5ed8/283ae72f8b05636fcdef41c9de300b26.png',
  EZETH:
    'https://static.debank.com/image/eth_token/logo_url/0xbf5495efe5db9ce00f80364c8b423567e58d2110/e4cac3df2fe7caa7122de22911e72a41.png',
  STS: 'https://static.debank.com/image/sonic_token/logo_url/0xe5da20f15420ad15de0fa650600afc998bbe3955/d339174dacd87c6ee0b3591c7b1b1b10.png',
  S: 'https://static.debank.com/image/sonic_token/logo_url/sonic/17d88e82ee2f7243922c0f2d3de580ce.png',
  WS: 'https://static.debank.com/image/sonic_token/logo_url/0x039e2fb66102314ce7b64ce5ce3e5183bc94ad38/c4faf4a1f3192ee5dc3184879182d7e3.png',
  USDBC:
    'https://static.debank.com/image/base_token/logo_url/0xd9aaec86b65d86f6a7b5b1b0c42ffa531710b6ca/02eafdd0ee21a4de9f19a6bc861f3024.png',
  WRSETH:
    'https://static.debank.com/image/blast_token/logo_url/0xe7903b1f75c534dd8159b313d92cdcfbc62cb3cd/570bd8c5a7c151124d71d35ccbfaaefb.png',
  'USD₮0':
    'https://static.debank.com/image/plasma_token/logo_url/0xb8ce59fc3717ada4c02eadf9682a9e934f625ebb/8bba37fddc2774e06a94b8952e3e3ad7.png',
  USDT0:
    'https://static.debank.com/image/plasma_token/logo_url/0xb8ce59fc3717ada4c02eadf9682a9e934f625ebb/8bba37fddc2774e06a94b8952e3e3ad7.png',
  ARB: 'https://static.debank.com/image/arb_token/logo_url/0x912ce59144191c1204e64559fe8253a0e49e6548/7623afc27299327fdb0b090fd67e8ff4.png',
  WBNB: 'https://static.debank.com/image/bsc_token/logo_url/0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c/1177dec1b9b7f58a799c3f22d93b04e1.png',
  AVAX: 'https://static.debank.com/image/project/logo_url/avax_wavax/e195cdd89f44bf3d0c65d38ce2c6c662.png',
  WAVAX:
    'https://static.debank.com/image/avax_token/logo_url/0xb31f66aa3c1e785363f0875a1b74e27b85fd66c7/753d82f0137617110f8dec56309b4065.png',
  AUSD: 'https://static.debank.com/image/mnt_token/logo_url/0x00000000efe302beaa2b3e6e1b18d08d69a9012a/c5d2361b611592a1b9981553c2788bf9.png',
  BTC: 'https://static.debank.com/image/coin/logo_url/btcb/fe230e468272b84aba78d08bb4140456.png',
  BTCB: 'https://static.debank.com/image/bsc_token/logo_url/0x7130d2a12b9bcbfae4f2634d864a1ee1ce3ead9c/6f9302fa889419e4ce8745931d2e19bf.png',
  OP: 'https://static.debank.com/image/op_token/logo_url/0x4200000000000000000000000000000000000042/a53059c98915e0b20ce4938896a59788.png',
  VBILL:
    'https://static.debank.com/image/eth_token/logo_url/0x2255718832bc9fd3be1caf75084f4803da14ff01/3bafebd1658fc5e0ff4f0721808954bd.png',
  JTRSY:
    'https://static.debank.com/image/base_token/logo_url/0x8c213ee79581ff4984583c6a801e5263418c4b86/df46d2f49ff2097c72c070583efc92bf.png',
  USYC: 'https://static.debank.com/image/eth_token/logo_url/0x136471a34f6ef19fe571effc1ca711fdb8e49f2b/7d4a234a0994a97bf862e7113d25af4a.png',
  XAUT0:
    'https://static.debank.com/image/hyper_token/logo_url/0xf4d9235269a96aadafc9adae454a0618ebe37949/b1a05e804b251bbd45fcc8f1ffe74a43.png',
  SAVAX:
    'https://static.debank.com/image/avax_token/logo_url/0x2b2c81e08f1af8835a78bb2a90ae924ace0ea4be/1c9f8f5ffdcd19e813f85159be7663a2.png',
  SYRUPUSDT:
    'https://static.debank.com/image/eth_token/logo_url/0x356b8d89c1e1239cbbb9de4815c39a1474d5ba7d/7071fa8d94bc1c23139bb45af26f5af9.png',
  PTUSDE: PT_USDE_ICON,
  PTSUSDE: PT_SUSDE_ICON,
  PTEUSDE: PT_EUSDE_ICON,
  WPOL: 'https://static.debank.com/image/matic_token/logo_url/0x0d500b1d8e8ef31e21c99d1db9a6444d3adf1270/8c043b86aa8131c15ecf578ce6bf2615.png',
  MATICX:
    'https://static.debank.com/image/matic_token/logo_url/0xfa68fb4628dff1028cfec22b4162fccd0d45efb6/49c8b7e2665db48c5cecdc06abe1787c.png',
  WXDAI:
    'https://static.debank.com/image/xdai_token/logo_url/0xe91d153e0b41518a2ce8dd3d7944fa863463a97d/517aa2ad7b72bcc682f1c953902aaf90.png',
  GNO: 'https://static.debank.com/image/xdai_token/logo_url/0x9c58bacc331c9aa871afd802db6379a98e80cedb/69e5fedeca09913fe078a8dca5b7e48c.png',
  EURE: 'https://static.debank.com/image/xdai_token/logo_url/0xcb444e90d8198415266c6a2724b7900fb12fc56e/2b7c77728757af62032284b30b1ffd9d.png',
  FDUSD:
    'https://static.debank.com/image/bsc_token/logo_url/0xc5f0f7b66764f6ec8c8dff7ba683102295e16409/9c61b134f82d8780005895d8fb6b19ab.png',
  CELO: 'https://static.debank.com/image/celo_token/logo_url/0x471ece3750da237f93b8e339c536989b8978a438/faae2c36714d55db1d7a36aba5868f6a.png',
  CUSD: 'https://static.debank.com/image/celo_token/logo_url/0x765de816845861e75a25fca122bb6898b8b1282a/17f6d58bd2a344a2098ef8123be88693.png',
  CEUR: 'https://static.debank.com/image/celo_token/logo_url/0xd8763cba276a3738e6de85b4b3bf5fded6d6ca73/f00fcdbf2e75d1d5a8dbbe57653ecbb5.png',
  FRAX: 'https://static.debank.com/image/coin/logo_url/frax/c9fc14504dda4d18f661628d56f73606.png',
  SUSD: 'https://static.debank.com/image/op_token/logo_url/0x8c6f28f2f1a3c87f0f938b96d27520d9751ec8d9/c699f829018dea55b6b49da32bc9a90d.png',
  XPL: 'https://static.debank.com/image/plasma_token/logo_url/plasma/baafefce3b9d43b12b0c016f30aff140.png',
  WXPL: 'https://static.debank.com/image/plasma_token/logo_url/plasma/baafefce3b9d43b12b0c016f30aff140.png',
  POL: 'https://static.debank.com/image/matic_token/logo_url/matic/6f5a6b6f0732a7a235131bd7804d357c.png',
  EURS: 'https://static.debank.com/image/matic_token/logo_url/0xe111178a87a3bff0c8d18decba5798827539ae99/ca99ce0331512012de85398c44db928b.png',
  GHST: 'https://static.debank.com/image/matic_token/logo_url/0x385eeac5cb85a38a9a07a70c73e0a3271cfb54a7/194b73f53ec0fedbb347851f5229f605.png',
  KBTC: 'https://static.debank.com/image/ink_token/logo_url/0x73e0c0d45e048d25fc26fa3159b0aa04bfa4db98/3be926c0ab287724f3048d2e85f5a887.png',
  USDG: 'https://static.debank.com/image/eth_token/logo_url/0xe343167631d89b6ffc58b88d6b7fb0228795491d/4cbeae5d28b9db12bcf655fae7a328bb.png',
  XDAI: 'https://static.debank.com/image/xdai_token/logo_url/xdai/297890dc063e6dfb6cb4065cdf38382e.png',
  CAKE: 'https://static.debank.com/image/bsc_token/logo_url/0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82/9003539eb61139bd494b7412b785d482.png',
  BNB: 'https://static.debank.com/image/coin/logo_url/bnb/9784283a36f23a58982fc964574ea530.png',
  SCR: 'https://static.debank.com/image/scrl_token/logo_url/0xd29687c813d741e2f938f4ac377128810e217b1b/0eabb4976c99ba1e66fdb9b3e5139dcf.png',
  ZK: 'https://static.debank.com/image/era_token/logo_url/0x5a7d6b2f92c77fad6ccabd7ee0624e64907eaf3e/c9f43a1c9fcec603e6a8a5e92a58a77a.png',
  METIS:
    'https://static.debank.com/image/metis_token/logo_url/0xdeaddeaddeaddeaddeaddeaddeaddeaddead0000/7485c0a61c1e05fdf707113b6b6ac917.png',
  USDM: 'https://static.debank.com/image/celo_token/logo_url/0x765de816845861e75a25fca122bb6898b8b1282a/17f6d58bd2a344a2098ef8123be88693.png',
  WMNT: 'https://static.debank.com/image/mnt_token/logo_url/0x78c1b0c915c4faa5fffa6cabf0219da63d7f4cb8/a443c78c33704d48f06e5686bb87f85e.png',
  XBETH:
    'https://static.debank.com/image/xlayer_token/logo_url/0xafeab3b85b6a56cf5f02317f0f7a23340eb983d7/dfead17e43d05edf27a583441e3bea7a.png',
  XSOL: 'https://static.debank.com/image/xlayer_token/logo_url/0x505000008de8748dbd4422ff4687a4fc9beba15b/161479dc95f1b7bc8411fb6607e376d6.png',
  XBTC: 'https://static.debank.com/image/xlayer_token/logo_url/0xb7c00000bcdeef966b20b3d884b98e64d2b06b4f/fc00faddc7beca3830dde38201e4df8f.png',
  WOKB: 'https://static.debank.com/image/xlayer_token/logo_url/0xe538905cf8410324e03a5a23c1c177a474d59b2b/b58d6980429c56560d9241765bdf9c2b.png',
  OKB: 'https://static.debank.com/image/xlayer_token/logo_url/xlayer/02e2fec5f8b2f5783ceb38d683557de3.png',
  XOKSOL:
    'https://static.debank.com/image/xlayer_token/logo_url/0x14a686103854dab7b8801e31979caa595835b25d/2adbdb72b62262f59088ebe408d9e6aa.png',
  XETH: 'https://static.debank.com/image/xlayer_token/logo_url/0xe7b000003a45145decf8a28fc755ad5ec5ea025a/87766bc25994907644fd286e319dad52.png',
  MUSD: 'https://static.debank.com/image/eth_token/logo_url/0xaca92e438df0b2401ff60da7e4337b687a2435da/bde4033efbcf8dfc1bd592b9d0bbdf01.png',
  ACRED:
    'https://static.debank.com/image/eth_token/logo_url/0x17418038ecf73ba4026c4f428547bf099706f27b/9689e887002de5701b78e50c809a88a3.png',
  SOLVBTC:
    'https://static.debank.com/image/ink_token/logo_url/0xae4efbc7736f963982aacb17efa37fcbab924cb3/f2b98fef037f89d4c1e5f675a85da19c.png',
  EURM: 'https://static.debank.com/image/celo_token/logo_url/0xd8763cba276a3738e6de85b4b3bf5fded6d6ca73/f00fcdbf2e75d1d5a8dbbe57653ecbb5.png',
  MNT: 'https://static.debank.com/image/eth_token/logo_url/0x3c3a81e81dc49a522a592e7622a7e711c06bf354/a443c78c33704d48f06e5686bb87f85e.png',
  SYRUPUSDC:
    'https://static.debank.com/image/eth_token/logo_url/0x80ac24aa929eaf5013f6436cda2a7ba190f5cc0b/a7faacaded044f7d84a2b8e21ae7babd.png',
  DPI: 'https://static.debank.com/image/eth_token/logo_url/0x1494ca1f11d487c2bbe4543e90080aeba4ba3c2b/feb43f922f3e344d42afbb598d0b2e7c.png',
  EURA: 'https://static.debank.com/image/eth_token/logo_url/0x1a7e4e63778b4f12a199c062f3efdd288afcbce8/ee004294d4abb5d51d078fb8151579d1.png',
  HINC: 'https://static.debank.com/image/eth_token/logo_url/0x015c477a4e2881c4b3bb8999f59ee4a04e812344/6fa60ea6b4f5bdfe91fecdffdb16e017.png',
  MAI: 'https://static.debank.com/image/matic_token/logo_url/0xa3fa99a148fa48d14ed51d610c367c61876997f1/be77e8e47016b1e9d3f01b7edc9b8d4f.png',
  SUSHI:
    'https://static.debank.com/image/eth_token/logo_url/0x6b3595068778dd592e39a122f4f5a5cf09c90fe2/734db10c3f3823086eb4251ff07078cc.png',
  USAT: 'https://static.debank.com/image/eth_token/logo_url/0x07041776f5007aca2a54844f50503a18a72a8b68/604ad1ed50b123ce3c1614734d0f5a74.png',
  CIRBTC:
    'https://static.debank.com/image/eth_token/logo_url/0x72dfb2e44f59c5ad2bafe84314e5b99a7cd5075e/ba6c0568a123610344a5aae4495ed64b.png',
  JEUR: 'https://static.debank.com/image/matic_token/logo_url/0x4e3decbb3645551b8a19f0ea1678079fcb33fb4c/c3551ad2d3425983e66bff80d1818573.png',
  KHYPE:
    'https://static.debank.com/image/hyper_token/logo_url/0xfd739d4e423301ce9385c1fb8850539d657c296d/c80ab8cb672513f5d9831c6a538f4cf5.png',
  MGLOBAL:
    'https://static.debank.com/image/eth_token/logo_url/0x7433806912eae67919e66aea853d46fa0aef98a8/d782e7b428c523f94177297d7b773498.png',
  MWIN: 'https://static.debank.com/image/eth_token/logo_url/0x4e72025984424e52838cf8953e2863eff036b67a/cc079b1ba83c8400c746aefc4971144b.png',
  STMATIC:
    'https://static.debank.com/image/matic_token/logo_url/0x3a58a54c066fdc0f2d55fc9c89f0415c92ebf3c4/2d5ff76341cf16ae829fcf7711dedd6d.png',
  STCUSD:
    'https://static.debank.com/image/eth_token/logo_url/0x88887be419578051ff9f4eb6c858a951921d8888/0eb356aa036a8fad3ad3dcf9aae712bf.png',
  SRUSDE:
    'https://static.debank.com/image/eth_token/logo_url/0x3d7d6fdf07ee548b939a80edbc9b2256d0cdc003/68df721294bc78e57fa0c4f8c05ab341.png',
  GNOSISSDAI:
    'https://static.debank.com/image/xdai_token/logo_url/0xaf204776c7245bf4147c2612bf6e5972ee483701/8230d73bf3b22b0b095a61c79f1815cb.png',
};

/**
 * Maps onchain symbols to different symbols.
 * This is useful when you want to explode symbols via _ to render multiple symbols or when the symbol has a bridge prefix or suffix.
 */
export const SYMBOL_MAP: { [key: string]: string } = {
  BPTBALWETH: 'BPT_BAL_WETH',
  BPTWBTCWETH: 'BPT_WBTC_WETH',
  UNIAAVEWETH: 'UNI_AAVE_WETH',
  UNIBATWETH: 'UNI_BAT_WETH',
  UNICRVWETH: 'UNI_CRV_WETH',
  UNIDAIUSDC: 'UNI_DAI_USDC',
  UNIDAIWETH: 'UNI_DAI_WETH',
  UNILINKWETH: 'UNI_LINK_WETH',
  UNIMKRWETH: 'UNI_MKR_WETH',
  UNIRENWETH: 'UNI_REN_WETH',
  UNISNXWETH: 'UNI_SNX_WETH',
  UNIUNIWETH: 'UNI_UNI_WETH',
  UNIUSDCWETH: 'UNI_USDC_WETH',
  UNIWBTCUSDC: 'UNI_WBTC_USDC',
  UNIWBTCWETH: 'UNI_WBTC_WETH',
  UNIYFIWETH: 'UNI_YFI_WETH',
  fUSDT: 'USDT',
  // avalanche
  'DAI.e': 'DAI',
  'LINK.e': 'LINK',
  'WBTC.e': 'WBTC',
  'WETH.e': 'WETH',
  'AAVE.e': 'AAVE',
  'USDT.e': 'USDT',
  'USDC.e': 'USDC',
  'BTC.b': 'BTC',
  // polygon
  miMATIC: 'MAI',
  // metis
  'm.USDC': 'USDC',
  'm.USDT': 'USDT',
  'm.DAI': 'DAI',
  // celo
  'USD₮': 'USDT',
};

/**
 * Pendle principal tokens have a new symbol per maturity (`PT-sUSDE-7MAY2026`,
 * or `PT sUSDe July` once renamed for display), so match on the underlying.
 */
const PT_SYMBOL_PATTERN = /^PT[\s-]+([^\s-]+)/i;

const findTokenIcon = (symbol: string): string | undefined =>
  TOKEN_ICON_MAP_PNG[(SYMBOL_MAP[symbol] || symbol).toUpperCase()];

export const getTokenIcon = (symbol: string): string => {
  if (!symbol) {
    return DEFAULT_TOKEN_ICON;
  }

  const ptUnderlying = symbol.match(PT_SYMBOL_PATTERN)?.[1];
  const icon = ptUnderlying
    ? findTokenIcon(`PT${ptUnderlying}`) || findTokenIcon(ptUnderlying)
    : findTokenIcon(symbol);

  return icon || DEFAULT_TOKEN_ICON;
};
