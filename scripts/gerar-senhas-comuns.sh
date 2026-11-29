#!/usr/bin/env bash
# Gera a cópia da lista de senhas comuns para o frontend (SPEC-076 §5.4).
#
# A fonte única é src/backend/Project.Infrastructure/Conta/senhas-comuns.txt, que o backend embute no assembly.
# O frontend avalia a senha no navegador com a mesma lista; esta cópia vem daqui e não se edita à mão.
# O teste SenhasComunsParidadeTests (backend) falha se a cópia e a fonte diferirem.
#
# Uso:  bash scripts/gerar-senhas-comuns.sh
set -euo pipefail

raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
fonte="$raiz/src/backend/Project.Infrastructure/Conta/senhas-comuns.txt"
destino="$raiz/src/frontend/src/app/core/senha/senhas-comuns.ts"

mkdir -p "$(dirname "$destino")"
itens="$(tr -d '\r' < "$fonte" | grep -v '^#' | grep -v '^$')"
if grep -q "['\\]" <<<"$itens"; then
  echo "A lista tem aspas simples ou barra invertida; ajuste a fonte ou o gerador." >&2
  exit 1
fi

{
  echo "// Gerado por scripts/gerar-senhas-comuns.sh a partir de src/backend/Project.Infrastructure/Conta/senhas-comuns.txt."
  echo "// Não edite à mão: o teste SenhasComunsParidadeTests (backend) falha se esta lista e a fonte diferirem."
  echo "export const SENHAS_COMUNS: readonly string[] = ["
  while IFS= read -r item; do
    echo "  '$item',"
  done <<<"$itens"
  echo "];"
} > "$destino"
echo "Gerado: $destino ($(grep -c "^  '" "$destino") senhas)"
