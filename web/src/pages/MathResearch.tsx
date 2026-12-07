import { Section } from '../components/ui'
import type { Indexed } from '../data'
import { useT } from '../i18n'

type Bilingual = [zh: string, en: string]
interface Topic {
  title: Bilingual
  ids: string[]
  finding: Bilingual
  parameters: Bilingual
  sources: [label: string, url: string][]
}

const lwe: [string, string] = ['Benchmarking Attacks on Learning with Errors (2024), Tables XI–XII', 'https://arxiv.org/html/2408.00882v2']
const reduction: [string, string] = ['Neural Lattice Reduction (2025 revision)', 'https://arxiv.org/abs/2311.08170v2']
const cogentic: [string, string] = ['Cogentic · Discrete Logarithms in Finite Fields of Fixed Characteristic (2026)', 'https://github.com/google-research/google-research/tree/master/cogentic_research_papers/discrete_logarithm']

const topics: Topic[] = [
  {
    title: ['模格上的带误差学习（Module-LWE）', 'Learning with errors over module lattices'],
    ids: ['kyber', 'ml-kem'],
    finding: ['在 Kyber 型基准中，SALSA 的机器学习方法在环次数 256、模秩 2、约 12 位模数、秘密恰有 9 个非零系数时，10 次实验成功 1 次（表 XI）。这是人为限制秘密重量后的结果。', 'On a Kyber-like benchmark with ring degree 256, module rank 2, a 12-bit modulus and exactly nine nonzero secret coefficients, the SALSA machine-learning method succeeded in one of ten trials (Table XI). The benchmark fixes the secret weight.'],
    parameters: ['FIPS 203 的 ML-KEM 使用模数 3329，三个参数集的模秩分别为 2、3、4。标准从中心二项分布采样秘密；上述实验无法给出标准密钥的恢复概率。', 'FIPS 203 specifies modulus 3329 and module ranks 2, 3 and 4. Its centered-binomial secret sampling differs from fixing the weight. The experiment does not estimate recovery probability for standard keys.'],
    sources: [lwe, ['FIPS 203, Table 2', 'https://doi.org/10.6028/NIST.FIPS.203']],
  },
  {
    title: ['模格短关系与签名', 'Short module-lattice relations in signatures'],
    ids: ['dilithium', 'ml-dsa-44', 'ml-dsa-65', 'ml-dsa-87'],
    finding: ['这组签名涉及 Module-LWE 和短整数解类假设。Kyber 基准测量稀疏秘密恢复；它没有测量满足签名验证条件的短关系或伪造成功率。', 'These signatures rely on Module-LWE and short-integer-solution assumptions. The Kyber benchmark measures sparse-secret recovery. It supplies no forgery rate or short relation satisfying signature verification.'],
    parameters: ['FIPS 204 固定环次数 256、模数 8380417。ML-DSA-44、65、87 的矩阵形状依次为 4×4、6×5、8×7，短向量界也随参数集而定。Dilithium 实现还需核对版本。', 'FIPS 204 fixes ring degree 256 and modulus 8380417. Matrix shapes are 4×4, 6×5 and 8×7 for ML-DSA-44, -65 and -87. Short-vector bounds depend on the parameter set. Dilithium implementations also require a version match.'],
    sources: [lwe, ['FIPS 204, Table 1', 'https://doi.org/10.6028/NIST.FIPS.204']],
  },
  {
    title: ['NTRU 格上的短向量', 'Short vectors in NTRU lattices'],
    ids: ['falcon'],
    finding: ['自监督神经网络在论文的格基约简基准上获得了与 LLL 相近的表现。评估指标是基的约简质量与成本，尚不足以估计 Falcon 签名伪造成本。', 'Self-supervised neural reduction performed comparably to LLL on the authors’ benchmarks. Basis quality and reduction cost alone do not quantify the cost of a Falcon forgery.'],
    parameters: ['Falcon-512 和 Falcon-1024 的环次数分别为 512、1024，模数均为 12289。具体比较需要匹配 NTRU 格结构及验签规定的范数界。', 'Falcon-512 and Falcon-1024 use ring degrees 512 and 1024 with modulus 12289. A concrete comparison requires the NTRU structure and the verification norm bound.'],
    sources: [reduction, ['Falcon specification', 'https://falcon-sign.info/falcon.pdf']],
  },
  {
    title: ['同态加密中的 Ring-LWE 与 LWE', 'Ring-LWE and LWE in homomorphic encryption'],
    ids: ['bfv', 'ckks', 'tfhe'],
    finding: ['同一基准也测试了同态加密型 Ring-LWE。在环次数 1024、约 29 位模数、重量 10 的三元秘密上，机器学习方法在 10 次中成功 2 次（表 XII）。论文测量的是特定分布的数学实例。', 'The same study tested HE-style Ring-LWE. At ring degree 1024, a 29-bit modulus and ternary secrets of weight ten, its ML method succeeded in two of ten trials (Table XII). This measures instances from a specific distribution.'],
    parameters: ['对照 BFV、CKKS 需取得实际环次数、密文模数及秘密和误差分布；TFHE 还要区分 LWE 维数和环上实例的参数。仅凭方案名称无法推定部署安全位数。', 'For BFV and CKKS, compare the deployed ring degree, ciphertext modulus and secret and error distributions. For TFHE, distinguish the LWE dimension from ring-instance parameters. Scheme names alone cannot identify deployed security levels.'],
    sources: [lwe, ['Homomorphic Encryption Security Guidelines', 'https://homomorphicencryption.org/security-guidelines/'], ['TFHE', 'https://eprint.iacr.org/2018/421']],
  },
  {
    title: ['配对群的离散对数与 BLS 签名', 'Discrete logarithms in pairing groups and BLS signatures'],
    ids: ['bn254-pairing', 'bls12-377-pairing', 'bls12-381-pairing', 'bw6-761-pairing', 'bls-bn254-signature', 'bls12-381-signature'],
    finding: ['Cogentic 的预印本报告了有限域乘法群离散对数的渐近进展，关键情形为特征 p 固定、扩张次数趋于无穷。配对目标群位于有限扩域中，因此值得跟踪该参数条件。', 'A Cogentic preprint reports an asymptotic discrete-logarithm result for finite-field multiplicative groups, notably at fixed characteristic as the extension degree grows. This parameter regime matters when comparing the result with a pairing target group.'],
    parameters: ['目录中的 BN254、BLS12-377、BLS12-381 使用嵌入度 12，BW6-761 使用 6，基域特征均为大素数。这里需要具体群阶与成本估计。BLS 的不可伪造性还涉及双线性群中的计算 Diffie–Hellman 类假设；论文未给这些签名的伪造实验。', 'BN254, BLS12-377 and BLS12-381 have embedding degree 12, BW6-761 has degree 6, and all have large prime characteristic. Concrete group orders and costs matter. BLS unforgeability also relies on computational Diffie–Hellman-type assumptions in bilinear groups. The paper reports no forgery experiment for these signatures.'],
    sources: [cogentic, ['arkworks curve parameters', 'https://github.com/arkworks-rs/curves'], ['BLS signatures', 'https://datatracker.ietf.org/doc/draft-irtf-cfrg-bls-signature/']],
  },
  {
    title: ['配对协议中的知识可靠性与承诺绑定性', 'Knowledge soundness and polynomial commitment binding'],
    ids: ['groth16', 'kzg'],
    finding: ['有限域离散对数结果与底层配对群有关。Groth16 要求证明者知道满足电路的见证；KZG 要求同一承诺不能在同一点被打开为两个不同的值。本次核对的研究没有在部署参数上展示上述性质失效。', 'Finite-field discrete logarithms concern the underlying pairing groups. Groth16 requires knowledge of a circuit witness. KZG evaluation binding prevents two different openings at the same point. The studies reviewed here do not demonstrate either property failing at deployed parameters.'],
    parameters: ['Groth16 需核对所用曲线、电路和电路专用参考串；KZG 需核对曲线、参考串支持的最高多项式次数及相应的 t-SDH 假设。两者都应记录参考串来源。', 'For Groth16 identify the curve, circuit and circuit-specific reference string. For KZG identify the curve, supported polynomial degree and corresponding t-SDH assumption. Record the setup provenance for both.'],
    sources: [cogentic, ['Groth (2016)', 'https://eprint.iacr.org/2016/260'], ['Kate, Zaverucha & Goldberg (2010)', 'https://cacr.uwaterloo.ca/techreports/2010/cacr2010-10.pdf']],
  },
  {
    title: ['曲线子群上的离散对数', 'Discrete logarithms in an elliptic-curve subgroup'],
    ids: ['pedersen-hash'],
    finding: ['Bieri 等用卷积网络从 Frobenius 迹预测有理数域上椭圆曲线的解析秩。该任务的输出是曲线不变量，无法据此推导有限域子群上点的离散对数或 Pedersen 哈希碰撞成本。', 'Bieri et al. used a convolutional network on Frobenius traces to predict the analytic rank of elliptic curves over the rationals. Its output is a curve invariant and gives no discrete-log or Pedersen collision cost for a finite-field subgroup.'],
    parameters: ['该条目的抗碰撞性依赖生成元间离散对数关系未知。核对实现时需确定 Baby Jubjub 或 Jubjub、子群阶、窗口编码和生成元选取。', 'Collision resistance relies on unknown discrete-log relations among generators. Identify the Baby Jubjub or Jubjub instance, subgroup order, window encoding and generator selection.'],
    sources: [['Bieri et al. (2026)', 'https://arxiv.org/abs/2603.17681v2'], ['Zcash protocol specification · PedersenHash', 'https://zips.z.cash/protocol/protocol.pdf']],
  },
  {
    title: ['素域多项式系统与哈希安全性', 'Prime-field polynomial systems and hash security'],
    ids: ['mimc', 'poseidon', 'poseidon2'],
    finding: ['Kera 等训练 Transformer，在由零维根理想生成的一类数据上学习计算 Gröbner 基。论文另行报告的数据生成提速不能当作哈希求原像提速。Poseidon 系列已有专门的经典代数分析，可作为实例比较的依据。', 'Kera et al. trained Transformers to compute Gröbner bases on synthetic systems from a class of zero-dimensional radical ideals. Their reported dataset-generation speedup does not measure hash preimage search. Dedicated classical algebraic analyses provide instance-specific comparisons for the Poseidon family.'],
    parameters: ['MiMC 需注明素域、指数、轮数与哈希模式；Poseidon 和 Poseidon2 还需记录状态宽度、完整轮和部分轮、线性层及输出长度。所引 AI 实验没有给出这些完整实例的碰撞或原像结果。', 'For MiMC record the field, exponent, rounds and hash mode. For Poseidon and Poseidon2 also identify width, full and partial rounds, linear layer and output length. The cited ML benchmark reports no collision or preimage result for these full instances.'],
    sources: [['Kera et al. · NeurIPS 2024', 'https://arxiv.org/abs/2311.12904v3'], ['MiMC design', 'https://eprint.iacr.org/2016/492'], ['Poseidon & Poseidon2 · algebraic analysis', 'https://eprint.iacr.org/2024/310']],
  },
]

export function MathResearch({ indexed }: { indexed: Indexed }) {
  const { lang } = useT()
  const i = lang === 'zh' ? 0 : 1
  const live = new Set(indexed.summary.lenses.find((l) => l.id === 'ai_math_watch')?.nodes.algorithm?.map(([id]) => id))
  return <Section title={['按数学难题查研究证据', 'Research evidence by mathematical problem'][i]}
    lede={['文献核对截至 2026-12-07。展开各组可查看实验结果、适用参数和原始来源。规格参数描述方案；项目采用的具体参数仍需实现证据。', 'Literature reviewed through 2026-12-07. Expand a group for findings, parameter scope and primary sources. Specification parameters describe schemes. Deployed choices require implementation evidence.'][i]}>
    {topics.map((topic) => {
      const ids = topic.ids.filter((id) => live.has(id))
      if (!ids.length) return null
      return <details className="math-topic" key={topic.ids[0]}>
        <summary><strong>{topic.title[i]}</strong><span className="muted small">{ids.map((id) => indexed.algoById.get(id)?.name ?? id).join(' · ')}</span></summary>
        <p>{topic.finding[i]}</p><p>{topic.parameters[i]}</p>
        <p className="small">{topic.sources.map(([label, url]) => <a key={url} href={url}>{label}</a>)}</p>
      </details>
    })}
  </Section>
}
