export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          after: Json | null
          before: Json | null
          company_id: string
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          ip: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          after?: Json | null
          before?: Json | null
          company_id: string
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          ip?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          after?: Json | null
          before?: Json | null
          company_id?: string
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          ip?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          created_at: string
          currency: string
          fiscal_year_start: number
          id: string
          industry: string | null
          name: string
          number_format: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          currency?: string
          fiscal_year_start?: number
          id?: string
          industry?: string | null
          name: string
          number_format?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          fiscal_year_start?: number
          id?: string
          industry?: string | null
          name?: string
          number_format?: string
          updated_at?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          city: string | null
          company_id: string
          country: string | null
          created_at: string
          customer_code: string | null
          id: string
          name: string
          sector: string | null
          updated_at: string
        }
        Insert: {
          city?: string | null
          company_id?: string
          country?: string | null
          created_at?: string
          customer_code?: string | null
          id?: string
          name: string
          sector?: string | null
          updated_at?: string
        }
        Update: {
          city?: string | null
          company_id?: string
          country?: string | null
          created_at?: string
          customer_code?: string | null
          id?: string
          name?: string
          sector?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_versions: {
        Row: {
          changed_at: string
          changed_by: string | null
          company_id: string
          driver_id: string
          id: string
          new_value: number | null
          old_value: number | null
          scenario_id: string
        }
        Insert: {
          changed_at?: string
          changed_by?: string | null
          company_id: string
          driver_id: string
          id?: string
          new_value?: number | null
          old_value?: number | null
          scenario_id: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          company_id?: string
          driver_id?: string
          id?: string
          new_value?: number | null
          old_value?: number | null
          scenario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_versions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_versions_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_versions_scenario_id_fkey"
            columns: ["scenario_id"]
            isOneToOne: false
            referencedRelation: "scenarios"
            referencedColumns: ["id"]
          },
        ]
      }
      drivers: {
        Row: {
          category: string
          company_id: string
          created_at: string
          entity_id: string | null
          id: string
          key: string
          period: number | null
          scenario_id: string
          unit: string
          updated_at: string
          value: number
        }
        Insert: {
          category: string
          company_id: string
          created_at?: string
          entity_id?: string | null
          id?: string
          key: string
          period?: number | null
          scenario_id: string
          unit?: string
          updated_at?: string
          value?: number
        }
        Update: {
          category?: string
          company_id?: string
          created_at?: string
          entity_id?: string | null
          id?: string
          key?: string
          period?: number | null
          scenario_id?: string
          unit?: string
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "drivers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drivers_scenario_id_fkey"
            columns: ["scenario_id"]
            isOneToOne: false
            referencedRelation: "scenarios"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_lines: {
        Row: {
          amount: number
          company_id: string
          computed_at: string
          id: string
          line_item: string
          period: number
          scenario_id: string
          statement: string
        }
        Insert: {
          amount?: number
          company_id: string
          computed_at?: string
          id?: string
          line_item: string
          period: number
          scenario_id: string
          statement: string
        }
        Update: {
          amount?: number
          company_id?: string
          computed_at?: string
          id?: string
          line_item?: string
          period?: number
          scenario_id?: string
          statement?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_lines_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_lines_scenario_id_fkey"
            columns: ["scenario_id"]
            isOneToOne: false
            referencedRelation: "scenarios"
            referencedColumns: ["id"]
          },
        ]
      }
      invites: {
        Row: {
          accepted_at: string | null
          company_id: string
          created_at: string
          created_by: string | null
          email: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          token: string
        }
        Insert: {
          accepted_at?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          email: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          token?: string
        }
        Update: {
          accepted_at?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          email?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "invites_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_lines: {
        Row: {
          city: string | null
          company_id: string
          country: string | null
          created_at: string
          customer_id: string
          id: string
          invoice_date: string
          invoice_no: string | null
          product_id: string
          quantity: number
          unit_price: number
          updated_at: string
        }
        Insert: {
          city?: string | null
          company_id?: string
          country?: string | null
          created_at?: string
          customer_id: string
          id?: string
          invoice_date: string
          invoice_no?: string | null
          product_id: string
          quantity: number
          unit_price: number
          updated_at?: string
        }
        Update: {
          city?: string | null
          company_id?: string
          country?: string | null
          created_at?: string
          customer_id?: string
          id?: string
          invoice_date?: string
          invoice_no?: string | null
          product_id?: string
          quantity?: number
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_lines_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      machine_groups: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "machine_groups_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      machines: {
        Row: {
          available_hours: number
          company_id: string
          created_at: string
          group_id: string
          id: string
          machine_no: string
          machine_type: string | null
          name: string
          production_rate: number
          target_setup_min: number
          updated_at: string
          upper_setup_min: number
        }
        Insert: {
          available_hours?: number
          company_id: string
          created_at?: string
          group_id: string
          id?: string
          machine_no: string
          machine_type?: string | null
          name: string
          production_rate?: number
          target_setup_min?: number
          updated_at?: string
          upper_setup_min?: number
        }
        Update: {
          available_hours?: number
          company_id?: string
          created_at?: string
          group_id?: string
          id?: string
          machine_no?: string
          machine_type?: string | null
          name?: string
          production_rate?: number
          target_setup_min?: number
          updated_at?: string
          upper_setup_min?: number
        }
        Relationships: [
          {
            foreignKeyName: "machines_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "machines_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "machine_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      material_costs: {
        Row: {
          company_id: string
          created_at: string
          id: string
          material_id: string
          period_id: string
          scenario_id: string | null
          unit_cost: number
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          material_id: string
          period_id: string
          scenario_id?: string | null
          unit_cost: number
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          material_id?: string
          period_id?: string
          scenario_id?: string | null
          unit_cost?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "material_costs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_costs_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_costs_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_costs_scenario_id_fkey"
            columns: ["scenario_id"]
            isOneToOne: false
            referencedRelation: "scenarios"
            referencedColumns: ["id"]
          },
        ]
      }
      materials: {
        Row: {
          code: string
          company_id: string
          created_at: string
          currency: string
          id: string
          name: string
          unit: string
          unit_cost: number
          updated_at: string
        }
        Insert: {
          code: string
          company_id: string
          created_at?: string
          currency?: string
          id?: string
          name: string
          unit?: string
          unit_cost?: number
          updated_at?: string
        }
        Update: {
          code?: string
          company_id?: string
          created_at?: string
          currency?: string
          id?: string
          name?: string
          unit?: string
          unit_cost?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "materials_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      periods: {
        Row: {
          company_id: string
          created_at: string
          end_date: string
          id: string
          idx: number
          kind: string
          month: number
          start_date: string
          year: number
        }
        Insert: {
          company_id: string
          created_at?: string
          end_date: string
          id?: string
          idx: number
          kind: string
          month: number
          start_date: string
          year: number
        }
        Update: {
          company_id?: string
          created_at?: string
          end_date?: string
          id?: string
          idx?: number
          kind?: string
          month?: number
          start_date?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "periods_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      prior_financials: {
        Row: {
          amount: number
          company_id: string
          created_at: string
          id: string
          line: string
          period_id: string
          updated_at: string
        }
        Insert: {
          amount?: number
          company_id: string
          created_at?: string
          id?: string
          line: string
          period_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          company_id?: string
          created_at?: string
          id?: string
          line?: string
          period_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "prior_financials_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prior_financials_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
        ]
      }
      product_families: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_families_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      product_materials: {
        Row: {
          company_id: string
          created_at: string
          id: string
          material_id: string
          product_id: string
          qty_per_unit: number
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          material_id: string
          product_id: string
          qty_per_unit?: number
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          material_id?: string
          product_id?: string
          qty_per_unit?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_materials_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_materials_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_materials_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_prices: {
        Row: {
          company_id: string
          created_at: string
          id: string
          period_id: string
          product_id: string
          scenario_id: string | null
          selling_price: number
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          period_id: string
          product_id: string
          scenario_id?: string | null
          selling_price: number
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          period_id?: string
          product_id?: string
          scenario_id?: string | null
          selling_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_prices_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_prices_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_prices_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_prices_scenario_id_fkey"
            columns: ["scenario_id"]
            isOneToOne: false
            referencedRelation: "scenarios"
            referencedColumns: ["id"]
          },
        ]
      }
      product_resource_times: {
        Row: {
          company_id: string
          created_at: string
          id: string
          minutes_per_unit: number
          product_id: string
          resource_id: string
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          minutes_per_unit?: number
          product_id: string
          resource_id: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          minutes_per_unit?: number
          product_id?: string
          resource_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_resource_times_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_resource_times_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_resource_times_resource_id_fkey"
            columns: ["resource_id"]
            isOneToOne: false
            referencedRelation: "resources"
            referencedColumns: ["id"]
          },
        ]
      }
      production_runs: {
        Row: {
          actual_cycle_min: number | null
          company_id: string
          created_at: string
          id: string
          machine_id: string
          minutes_run: number | null
          product_id: string
          run_date: string
          setup_min: number | null
          units: number | null
          updated_at: string
        }
        Insert: {
          actual_cycle_min?: number | null
          company_id: string
          created_at?: string
          id?: string
          machine_id: string
          minutes_run?: number | null
          product_id: string
          run_date: string
          setup_min?: number | null
          units?: number | null
          updated_at?: string
        }
        Update: {
          actual_cycle_min?: number | null
          company_id?: string
          created_at?: string
          id?: string
          machine_id?: string
          minutes_run?: number | null
          product_id?: string
          run_date?: string
          setup_min?: number | null
          units?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "production_runs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_runs_machine_id_fkey"
            columns: ["machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_runs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          active: boolean
          category: string | null
          commission_per_unit: number
          company_id: string
          created_at: string
          family_id: string | null
          freight_per_unit: number
          id: string
          max_potential_units: number
          name: string
          price: number
          sku: string
          updated_at: string
          variable_labor: number
        }
        Insert: {
          active?: boolean
          category?: string | null
          commission_per_unit?: number
          company_id: string
          created_at?: string
          family_id?: string | null
          freight_per_unit?: number
          id?: string
          max_potential_units?: number
          name: string
          price?: number
          sku: string
          updated_at?: string
          variable_labor?: number
        }
        Update: {
          active?: boolean
          category?: string | null
          commission_per_unit?: number
          company_id?: string
          created_at?: string
          family_id?: string | null
          freight_per_unit?: number
          id?: string
          max_potential_units?: number
          name?: string
          price?: number
          sku?: string
          updated_at?: string
          variable_labor?: number
        }
        Relationships: [
          {
            foreignKeyName: "products_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_family_fk"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "product_families"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          company_id: string
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          is_active: boolean
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          is_active?: boolean
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          is_active?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      project_settings: {
        Row: {
          company_id: string
          created_at: string
          cycle_formula: string
          forecast_start: string
          historic_start: string
          horizon_months: number
          id: string
          production_type: string
          production_type_set: boolean
          review_frequency: string
          setup_completed: boolean
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          cycle_formula?: string
          forecast_start: string
          historic_start: string
          horizon_months?: number
          id?: string
          production_type?: string
          production_type_set?: boolean
          review_frequency?: string
          setup_completed?: boolean
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          cycle_formula?: string
          forecast_start?: string
          historic_start?: string
          horizon_months?: number
          id?: string
          production_type?: string
          production_type_set?: boolean
          review_frequency?: string
          setup_completed?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_settings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      resources: {
        Row: {
          capacity_hours: number
          company_id: string
          created_at: string
          id: string
          is_constraint: boolean
          name: string
          updated_at: string
        }
        Insert: {
          capacity_hours?: number
          company_id: string
          created_at?: string
          id?: string
          is_constraint?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          capacity_hours?: number
          company_id?: string
          created_at?: string
          id?: string
          is_constraint?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "resources_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      routings: {
        Row: {
          company_id: string
          created_at: string
          cycle_min: number
          id: string
          machine_id: string
          product_id: string
          sequence: number
          setup_min: number
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          cycle_min?: number
          id?: string
          machine_id: string
          product_id: string
          sequence: number
          setup_min?: number
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          cycle_min?: number
          id?: string
          machine_id?: string
          product_id?: string
          sequence?: number
          setup_min?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "routings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routings_machine_id_fkey"
            columns: ["machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routings_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      scenarios: {
        Row: {
          base_scenario_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_locked: boolean
          name: string
          status: string
          updated_at: string
          version_type: Database["public"]["Enums"]["version_type"]
        }
        Insert: {
          base_scenario_id?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_locked?: boolean
          name: string
          status?: string
          updated_at?: string
          version_type?: Database["public"]["Enums"]["version_type"]
        }
        Update: {
          base_scenario_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_locked?: boolean
          name?: string
          status?: string
          updated_at?: string
          version_type?: Database["public"]["Enums"]["version_type"]
        }
        Relationships: [
          {
            foreignKeyName: "scenarios_base_scenario_id_fkey"
            columns: ["base_scenario_id"]
            isOneToOne: false
            referencedRelation: "scenarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scenarios_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          company_id: string
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      velocity_results: {
        Row: {
          company_id: string
          computed_at: string
          contribution_margin: number | null
          id: string
          product_id: string
          profit_velocity: number | null
          scenario_id: string
          score: number | null
          throughput: number | null
        }
        Insert: {
          company_id: string
          computed_at?: string
          contribution_margin?: number | null
          id?: string
          product_id: string
          profit_velocity?: number | null
          scenario_id: string
          score?: number | null
          throughput?: number | null
        }
        Update: {
          company_id?: string
          computed_at?: string
          contribution_margin?: number | null
          id?: string
          product_id?: string
          profit_velocity?: number | null
          scenario_id?: string
          score?: number | null
          throughput?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "velocity_results_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "velocity_results_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "velocity_results_scenario_id_fkey"
            columns: ["scenario_id"]
            isOneToOne: false
            referencedRelation: "scenarios"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      product_material_cost: {
        Row: {
          company_id: string | null
          material_cost: number | null
          period_id: string | null
          product_id: string | null
          scenario_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "material_costs_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_costs_scenario_id_fkey"
            columns: ["scenario_id"]
            isOneToOne: false
            referencedRelation: "scenarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_materials_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_materials_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      bootstrap_user: {
        Args: {
          _company_name?: string
          _full_name?: string
          _invite_token?: string
          _with_demo?: boolean
        }
        Returns: string
      }
      can_write: { Args: never; Returns: boolean }
      current_company_id: { Args: never; Returns: string }
      generate_periods: { Args: { _company: string }; Returns: number }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: never; Returns: boolean }
      log_event: {
        Args: { _action: string; _entity?: string }
        Returns: undefined
      }
      request_ip: { Args: never; Returns: string }
      seed_company_data: {
        Args: { _company: string; _user: string }
        Returns: undefined
      }
      seed_finance_drivers: {
        Args: { _company: string; _growth: number; _scenario: string }
        Returns: undefined
      }
      seed_scenario_drivers: {
        Args: {
          _company: string
          _mix_shift: boolean
          _overhead: number
          _price_pct: number
          _scenario: string
          _volume: number
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "analyst" | "viewer"
      version_type: "Actual" | "Budget" | "Forecast" | "Simulation"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "analyst", "viewer"],
      version_type: ["Actual", "Budget", "Forecast", "Simulation"],
    },
  },
} as const
