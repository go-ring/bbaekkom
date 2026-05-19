ALTER TABLE report_development_levels DROP CHECK report_development_levels_chk_2;
ALTER TABLE report_development_levels ADD CONSTRAINT report_development_levels_chk_2 CHECK (context_understanding_score >= 0.00 AND context_understanding_score <= 100.00);
