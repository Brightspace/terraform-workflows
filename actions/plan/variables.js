const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

function configureVariables({ workspace_config, variable_secrets, core }) {
	const secrets = parseObject(variable_secrets || '{}', 'TERRAFORM_VARIABLE_SECRETS');
	const config = parseObject(workspace_config, 'Workspace config');
	const variables = Object.hasOwn(config, 'variables') ? config.variables : {};
	const workspaceKey = config.key;

	if (!isObject(variables)) {
		throw new Error(`Workspace ${workspaceKey}: variables must be a JSON object`);
	}
	if (Object.keys(variables).length === 0) {
		core.setOutput('variables_file', '');
		return;
	}

	function resolve(value, variablePath) {
		if (typeof value === 'string') {
			if (!value.startsWith('@secret:')) {
				return value;
			}
			const alias = value.slice('@secret:'.length);
			if (typeof secrets[alias] !== 'string') {
				throw new Error(`Workspace ${workspaceKey}: ${variablePath} references invalid secret alias "${alias}"`);
			}
			core.setSecret(secrets[alias]);
			return secrets[alias];
		}
		if (Array.isArray(value)) {
			return value.map((entry, index) => resolve(entry, `${variablePath}[${index}]`));
		}
		if (isObject(value)) {
			return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, resolve(entry, `${variablePath}.${key}`)]));
		}
		return value;
	}

	const resolvedVariables = resolve(variables, 'variables');
	const file = path.join(process.env.RUNNER_TEMP, `terraform-variables-${randomUUID()}.tfvars.json`);
	core.setOutput('variables_file', file);
	fs.writeFileSync(file, JSON.stringify(resolvedVariables), { mode: 0o600, flag: 'wx' });
}

function isObject(value) {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseObject(json, name) {
	let value;
	try {
		value = JSON.parse(json);
	} catch {
		throw new Error(`${name} must be a valid JSON object. Received: ${json}`);
	}

	if (!isObject(value)) {
		throw new Error(`${name} must be a JSON object. Received: ${json}`);
	}
	return value;
}

module.exports = { configureVariables };
