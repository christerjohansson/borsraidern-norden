import { loadCompanies } from '../loadCompanies';
import se from './se.json';
import fi from './fi.json';
import dk from './dk.json';
import no from './no.json';
import is from './is.json';
import fiktiva from './fiktiva.json';
import type { CompanySeed } from '../../engine/types';

export const ALL_COMPANIES: CompanySeed[] = loadCompanies([...se, ...fi, ...dk, ...no, ...is, ...fiktiva]);
