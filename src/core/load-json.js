// JSON loader. See README.md, part "load-json".

export async function loadJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`loadJson: ${url} gave status ${response.status}`);
  }
  return response.json();
}
