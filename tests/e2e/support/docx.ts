import { crc32, deflateSync } from 'node:zlib';

/** Zip sem compressão (método "stored"), só o necessário para montar um .docx de teste sem biblioteca. */
function zip(arquivos: Record<string, string | Buffer>): Buffer {
  const partes: Buffer[] = [];
  const central: Buffer[] = [];
  let deslocamento = 0;
  for (const [nome, texto] of Object.entries(arquivos)) {
    const nomeBytes = Buffer.from(nome, 'utf8');
    const dados = typeof texto === 'string' ? Buffer.from(texto, 'utf8') : texto;
    const crc = crc32(dados);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // versão
    local.writeUInt16LE(0x0800, 6); // nome em UTF-8
    local.writeUInt16LE(0, 8); // sem compressão
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dados.length, 18);
    local.writeUInt32LE(dados.length, 22);
    local.writeUInt16LE(nomeBytes.length, 26);
    partes.push(local, nomeBytes, dados);

    const entrada = Buffer.alloc(46);
    entrada.writeUInt32LE(0x02014b50, 0);
    entrada.writeUInt16LE(20, 4);
    entrada.writeUInt16LE(20, 6);
    entrada.writeUInt16LE(0x0800, 8);
    entrada.writeUInt32LE(crc, 16);
    entrada.writeUInt32LE(dados.length, 20);
    entrada.writeUInt32LE(dados.length, 24);
    entrada.writeUInt16LE(nomeBytes.length, 28);
    entrada.writeUInt32LE(deslocamento, 42);
    central.push(entrada, nomeBytes);
    deslocamento += local.length + nomeBytes.length + dados.length;
  }
  const diretorio = Buffer.concat(central);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0);
  fim.writeUInt16LE(Object.keys(arquivos).length, 8);
  fim.writeUInt16LE(Object.keys(arquivos).length, 10);
  fim.writeUInt32LE(diretorio.length, 12);
  fim.writeUInt32LE(deslocamento, 16);
  return Buffer.concat([...partes, diretorio, fim]);
}

/** .docx mínimo (A4), com duas páginas (quebra de página explícita) e a tag {{contratante_nome}} na primeira. */
export function docxDeDuasPaginas(): Buffer {
  const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  return zip({
    '[Content_Types].xml':
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels':
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml':
      `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="${ns}"><w:body>` +
      '<w:p><w:r><w:t>Contrato Word de teste, primeira página. Contratante: {{contratante_nome}}.</w:t></w:r></w:p>' +
      '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' +
      '<w:p><w:r><w:t>Segunda página do contrato Word de teste.</w:t></w:r></w:p>' +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr>' +
      '</w:body></w:document>',
  });
}

/**
 * .docx mínimo (A4) com um hyperlink externo por alvo (texto "link0", "link1"...), para testar links hostis
 * (`javascript:`, `data:`) na prévia do contrato Word.
 */
export function docxComLinks(alvos: string[]): Buffer {
  const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const escapar = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return zip({
    '[Content_Types].xml':
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/_rels/document.xml.rels':
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      alvos.map((alvo, i) => `<Relationship Id="rIdL${i}" Type="${rel}/hyperlink" Target="${escapar(alvo)}" TargetMode="External"/>`).join('') +
      '</Relationships>',
    'word/document.xml':
      `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="${ns}" xmlns:r="${rel}"><w:body>` +
      '<w:p><w:r><w:t xml:space="preserve">Contrato com links: </w:t></w:r>' +
      alvos.map((_, i) => `<w:hyperlink r:id="rIdL${i}"><w:r><w:t>link${i}</w:t></w:r></w:hyperlink><w:r><w:t xml:space="preserve"> </w:t></w:r>`).join('') +
      '</w:p>' +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr>' +
      '</w:body></w:document>',
  });
}

/** PNG de uma cor só (RGB), sem biblioteca: serve de imagem de fundo nos .docx de teste. */
export function pngDeUmaCor(largura: number, altura: number, [r, g, b]: [number, number, number]): Buffer {
  const linha = Buffer.alloc(1 + largura * 3);
  for (let x = 0; x < largura; x++) {
    linha[1 + x * 3] = r;
    linha[2 + x * 3] = g;
    linha[3 + x * 3] = b;
  }
  const bruto = Buffer.concat(Array.from({ length: altura }, () => linha));
  const bloco = (tipo: string, dados: Buffer) => {
    const corpo = Buffer.concat([Buffer.from(tipo, 'ascii'), dados]);
    const tamanho = Buffer.alloc(4);
    tamanho.writeUInt32BE(dados.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(corpo));
    return Buffer.concat([tamanho, corpo, crc]);
  };
  const cabecalho = Buffer.alloc(13);
  cabecalho.writeUInt32BE(largura, 0);
  cabecalho.writeUInt32BE(altura, 4);
  cabecalho[8] = 8; // 8 bits por canal
  cabecalho[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco('IHDR', cabecalho),
    bloco('IDAT', deflateSync(bruto)),
    bloco('IEND', Buffer.alloc(0)),
  ]);
}

export const FUNDO_BEGE: [number, number, number] = [237, 227, 220];

/**
 * .docx A4 de duas páginas como o modelo do dono: imagem de fundo do tamanho da página, ancorada no cabeçalho e atrás
 * do texto (posição relativa à página, a partir do canto), e rodapé "Página {PAGE} de {NUMPAGES}". `campos`:
 * 'complexos' (fldChar, com o valor em cache vazio, como o Word grava às vezes), 'cache' (fldChar com "1" e "1" gravados)
 * ou 'simples' (fldSimple).
 */
export function docxComFundoEPaginas(campos: 'complexos' | 'cache' | 'simples' = 'complexos'): Buffer {
  const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const xmlns = `xmlns:w="${ns}" xmlns:r="${rel}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"`;
  const A4 = { cx: 7560310, cy: 10692130 }; // 595,3 x 841,9 pt em EMU
  const campo = (instr: string, cache: string) =>
    campos === 'simples'
      ? `<w:fldSimple w:instr=" ${instr} "><w:r><w:t>${cache}</w:t></w:r></w:fldSimple>`
      : '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
        `<w:r><w:instrText xml:space="preserve"> ${instr} </w:instrText></w:r>` +
        '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
        (campos === 'cache' ? `<w:r><w:t>${cache}</w:t></w:r>` : '') +
        '<w:r><w:fldChar w:fldCharType="end"/></w:r>';
  const texto = (t: string) => `<w:r><w:t xml:space="preserve">${t}</w:t></w:r>`;
  return zip({
    '[Content_Types].xml':
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' +
      '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>',
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/_rels/document.xml.rels':
      `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdH" Type="${rel}/header" Target="header1.xml"/><Relationship Id="rIdF" Type="${rel}/footer" Target="footer1.xml"/></Relationships>`,
    'word/_rels/header1.xml.rels': `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdImg" Type="${rel}/image" Target="media/fundo.png"/></Relationships>`,
    'word/media/fundo.png': pngDeUmaCor(64, 90, FUNDO_BEGE),
    'word/header1.xml':
      `<?xml version="1.0" encoding="UTF-8"?><w:hdr ${xmlns}><w:p><w:r><w:drawing>` +
      '<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="0" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1">' +
      '<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionV>' +
      `<wp:extent cx="${A4.cx}" cy="${A4.cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="1" name="Fundo"/><wp:cNvGraphicFramePr/>` +
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="fundo.png"/><pic:cNvPicPr/></pic:nvPicPr>' +
      `<pic:blipFill><a:blip r:embed="rIdImg"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${A4.cx}" cy="${A4.cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>` +
      '</wp:anchor></w:drawing></w:r></w:p></w:hdr>',
    'word/footer1.xml': `<?xml version="1.0" encoding="UTF-8"?><w:ftr ${xmlns}><w:p><w:pPr><w:jc w:val="right"/></w:pPr>${texto('Página ')}${campo('PAGE', '1')}${texto(' de ')}${campo('NUMPAGES', '2')}</w:p></w:ftr>`,
    'word/document.xml':
      `<?xml version="1.0" encoding="UTF-8"?><w:document ${xmlns}><w:body>` +
      '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="28"/></w:rPr><w:t>CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE ASSESSORIA</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>Contrato com fundo de página, primeira página.</w:t></w:r></w:p>' +
      '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">CONTRATADA: </w:t></w:r><w:r><w:t>Ateliê Exemplo Cerimonial, inscrita sob o CNPJ 11.222.333/0001-81.</w:t></w:r></w:p>' +
      '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">CONTRATANTE: </w:t></w:r><w:r><w:t>Ana Exemplo, e-mail ana@exemplo.test.</w:t></w:r></w:p>' +
      '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">EVENTO: </w:t></w:r><w:r><w:t>Casamento em 15 de maio de 2027, cerca de 120 convidados.</w:t></w:r></w:p>' +
      '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' +
      '<w:p><w:r><w:t>Segunda página do contrato com fundo.</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>CLÁUSULA 1ª – DO OBJETO. Assessoria completa do evento: planejamento, apoio na escolha dos fornecedores e coordenação no dia.</w:t></w:r></w:p>' +
      '<w:sectPr><w:headerReference w:type="default" r:id="rIdH"/><w:footerReference w:type="default" r:id="rIdF"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr>' +
      '</w:body></w:document>',
  });
}
