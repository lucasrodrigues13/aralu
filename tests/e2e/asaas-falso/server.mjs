// Asaas falso do ambiente E2E: responde as rotas v3 que o aralu usa (AsaasCliente.cs), guarda tudo em memória.
// Webhooks não saem daqui: o teste posta direto em /api/v1/webhooks/asaas, controlando ordem e repetição.
// GET /_estado devolve o que foi criado, para o teste conferir o que a API mandou ao Asaas.
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

const estado = { clientes: new Map(), assinaturas: new Map(), cobrancas: new Map(), chamadas: [], falharEstorno: false };

const json = (res, status, corpo) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(corpo));
};

const lerCorpo = (req) =>
  new Promise((ok) => {
    let dados = '';
    req.on('data', (parte) => (dados += parte));
    req.on('end', () => ok(dados ? JSON.parse(dados) : {}));
  });

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://asaas');
  const caminho = url.pathname;
  let m;
  const corpo = ['POST', 'PUT'].includes(req.method) ? await lerCorpo(req) : {};

  if (caminho === '/_estado') {
    return json(res, 200, {
      clientes: [...estado.clientes.values()],
      assinaturas: [...estado.assinaturas.values()],
      cobrancas: [...estado.cobrancas.values()],
      chamadas: estado.chamadas,
    });
  }
  if (caminho === '/_zerar' && req.method === 'POST') {
    for (const mapa of [estado.clientes, estado.assinaturas, estado.cobrancas]) mapa.clear();
    estado.chamadas.length = 0;
    estado.falharEstorno = false;
    return json(res, 200, { ok: true });
  }
  // Liga/desliga a falha do estorno (Asaas fora do ar ou sem saldo), para o teste exercitar o "Pendente" (SPEC-070 §5.6).
  // O webhook não passa por aqui: o teste que quer uma cobrança "paga" no Asaas falso (para o estorno achá-la e a
  // remoção de pendentes não a apagar) marca o status por esta rota.
  if ((m = caminho.match(/^\/_cobrancas\/([^/]+)\/status$/)) && req.method === 'POST') {
    const cobranca = estado.cobrancas.get(m[1]);
    if (!cobranca) return json(res, 404, { errors: [{ description: 'Cobrança não encontrada' }] });
    cobranca.status = corpo.status;
    return json(res, 200, cobranca);
  }
  if (caminho === '/_falhar-estorno' && req.method === 'POST') {
    estado.falharEstorno = corpo.ativo !== false;
    return json(res, 200, { falharEstorno: estado.falharEstorno });
  }

  if (req.headers['access_token'] !== process.env.ASAAS_API_KEY) {
    return json(res, 401, { errors: [{ code: 'invalid_access_token', description: 'Chave inválida' }] });
  }
  estado.chamadas.push({ metodo: req.method, caminho, corpo });

  if (req.method === 'POST' && caminho === '/v3/customers') {
    const cliente = { id: `cus_${randomUUID()}`, ...corpo };
    estado.clientes.set(cliente.id, cliente);
    return json(res, 200, cliente);
  }
  if (req.method === 'POST' && caminho === '/v3/subscriptions') {
    const assinatura = { id: `sub_${randomUUID()}`, status: 'ACTIVE', ...corpo };
    estado.assinaturas.set(assinatura.id, assinatura);
    const cobranca = {
      id: `pay_${randomUUID()}`,
      subscription: assinatura.id,
      customer: corpo.customer,
      value: corpo.value,
      dueDate: corpo.nextDueDate,
      status: 'PENDING',
      billingType: corpo.billingType,
      invoiceUrl: 'http://asaas-falso/fatura',
    };
    estado.cobrancas.set(cobranca.id, cobranca);
    return json(res, 200, assinatura);
  }
  if ((m = caminho.match(/^\/v3\/subscriptions\/([^/]+)\/payments$/)) && req.method === 'GET') {
    const data = [...estado.cobrancas.values()].filter((c) => c.subscription === m[1]);
    return json(res, 200, { object: 'list', totalCount: data.length, data });
  }
  if ((m = caminho.match(/^\/v3\/subscriptions\/([^/]+)$/)) && req.method === 'PUT') {
    const assinatura = estado.assinaturas.get(m[1]);
    if (!assinatura) return json(res, 404, { errors: [{ description: 'Assinatura não encontrada' }] });
    Object.assign(assinatura, corpo);
    return json(res, 200, assinatura);
  }
  if (req.method === 'POST' && caminho === '/v3/payments') {
    const cobranca = { id: `pay_${randomUUID()}`, status: 'PENDING', invoiceUrl: 'http://asaas-falso/fatura', ...corpo };
    estado.cobrancas.set(cobranca.id, cobranca);
    return json(res, 200, cobranca);
  }
  if ((m = caminho.match(/^\/v3\/payments\/([^/]+)$/)) && req.method === 'GET') {
    const cobranca = estado.cobrancas.get(m[1]);
    return cobranca ? json(res, 200, cobranca) : json(res, 404, { errors: [{ description: 'Cobrança não encontrada' }] });
  }
  // Estorno integral (SPEC-070 §6.2): REFUNDED na hora, ou erro quando o teste pede a falha.
  if ((m = caminho.match(/^\/v3\/payments\/([^/]+)\/refund$/)) && req.method === 'POST') {
    const cobranca = estado.cobrancas.get(m[1]);
    if (!cobranca) return json(res, 404, { errors: [{ description: 'Cobrança não encontrada' }] });
    if (estado.falharEstorno) return json(res, 400, { errors: [{ code: 'insufficient_balance', description: 'Saldo insuficiente para o estorno' }] });
    cobranca.status = 'REFUNDED';
    return json(res, 200, cobranca);
  }
  if ((m = caminho.match(/^\/v3\/payments\/([^/]+)$/)) && req.method === 'DELETE') {
    // Como o Asaas: cobrança já paga ou estornada não se remove.
    if (['CONFIRMED', 'RECEIVED', 'REFUNDED'].includes(estado.cobrancas.get(m[1])?.status)) {
      return json(res, 400, { errors: [{ description: 'Não é possível remover uma cobrança paga' }] });
    }
    estado.cobrancas.delete(m[1]);
    return json(res, 200, { deleted: true, id: m[1] });
  }

  return json(res, 404, { errors: [{ description: `Rota não simulada: ${req.method} ${caminho}` }] });
}).listen(8080, () => console.log('asaas-falso ouvindo em 8080'));
